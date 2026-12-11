import React, { useState, useEffect, useRef } from 'react';
import { useT, localizeError } from '../LanguageContext';
import { DiarizationResult, LicenseStatus, Utterance } from '../types/api';
import Instrument from '../motion/Instrument';
import Printer from '../motion/Printer';
import Dialog from '../motion/Dialog';
import { AutoHeight, Pop, Reveal } from '../motion/react';
import { levelFromRms, rmsFromTimeDomain, stripLeadingSymbols } from '../motion/level';

type State = 'idle' | 'recording' | 'transcribing' | 'transcribed' | 'analyzing' | 'done';
type ProcessMode = 'summary' | 'action_plan' | 'meeting_notes';
type ExportFormat = 'txt' | 'md' | 'pdf' | 'docx';

interface Props {
  licenseStatus?: LicenseStatus | null;
  onLicenseChange?: (status: LicenseStatus) => void;
  onSessionSaved?: () => void;
  onGetLicense?: () => void;
}

export default function RecordingView({ licenseStatus, onLicenseChange, onSessionSaved, onGetLicense }: Props = {}) {
  const { t, lang } = useT();
  const [state, setState] = useState<State>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [utterances, setUtterances] = useState<Utterance[]>([]);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState<string[]>([]);
  const [actions, setActions] = useState<{ task: string; owner: string; deadline: string }[]>([]);
  const [error, setError] = useState('');
  const [hasSysAudio, setHasSysAudio] = useState(false);
  const [activeMode, setActiveMode] = useState<ProcessMode | null>(null);
  const [savedSessionId, setSavedSessionId] = useState<string | null>(null);
  const [editTranscript, setEditTranscript] = useState('');
  const [editSaving, setEditSaving] = useState(false);
  const [showConsent, setShowConsent] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentGiven, setConsentGiven] = useState(false);
  const [recordingLang, setRecordingLang] = useState('auto');
  const [processingElapsed, setProcessingElapsed] = useState(0);
  const [isSessionFinalized, setIsSessionFinalized] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [exportPath, setExportPath] = useState('');
  const [copyMenu, setCopyMenu] = useState<{ x: number; y: number; source: 'preview' | 'editor'; allText: string } | null>(null);

  const timerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const liveTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const processingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const levelBufRef = useRef<Uint8Array | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef   = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const startedAtRef = useRef<number>(0);
  const endedAtRef   = useRef<number>(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const sysStreamRef = useRef<MediaStream | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);
  const audioRef     = useRef<HTMLAudioElement | null>(null);
  const lastLiveChunkRef = useRef<number>(0);
  const transcriptRef = useRef('');
  const stateRef = useRef<State>('idle');
  const savedSessionIdRef = useRef<string | null>(null);
  const diarizationTokenRef = useRef(0);
  const latestDiarizationRef = useRef<DiarizationResult | null>(null);
  const draftPromiseRef = useRef<Promise<string | null> | null>(null);
  const audioSavedForSessionRef = useRef<string | null>(null);
  const isSessionFinalizedRef = useRef(false);
  const previewTranscriptRef = useRef<HTMLTextAreaElement | null>(null);
  // The copy menu springs closed after copyMenu is cleared; keep its last position/text for that motion.
  const lastCopyMenu = useRef<{ x: number; y: number; source: 'preview' | 'editor'; allText: string } | null>(null);
  if (copyMenu) lastCopyMenu.current = copyMenu;
  const editorTranscriptRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    window.api.getSetting('recording_consent_given').then(val => {
      if (val === 'true') setConsentGiven(true);
    });
    window.api.getSetting('language').then(val => {
      if (val) setRecordingLang(val);
    });
  }, []);

  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    savedSessionIdRef.current = savedSessionId;
  }, [savedSessionId]);

  useEffect(() => {
    isSessionFinalizedRef.current = isSessionFinalized;
  }, [isSessionFinalized]);

  useEffect(() => {
    if (state === 'transcribing' || state === 'analyzing') {
      setProcessingElapsed(0);
      processingTimerRef.current = setInterval(() => setProcessingElapsed(s => s + 1), 1000);
    } else {
      if (processingTimerRef.current) {
        clearInterval(processingTimerRef.current);
        processingTimerRef.current = null;
      }
    }
  }, [state]);

  useEffect(() => {
    return () => {
      timerRef.current && clearInterval(timerRef.current);
      liveTimerRef.current && clearInterval(liveTimerRef.current);
      processingTimerRef.current && clearInterval(processingTimerRef.current);
      analyserRef.current = null;
      audioCtxRef.current?.close();
      micStreamRef.current?.getTracks().forEach(tr => tr.stop());
      sysStreamRef.current?.getTracks().forEach(tr => tr.stop());
    };
  }, []);

  useEffect(() => {
    if (!copyMenu) return;
    const close = () => setCopyMenu(null);
    const closeOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCopyMenu(null);
    };
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [copyMenu]);

  const handleStartClick = () => {
    if (!consentGiven) {
      setConsentChecked(false);
      setShowConsent(true);
    } else {
      startRecording();
    }
  };

  const handleConsentAccept = async () => {
    await window.api.setSetting('recording_consent_given', 'true');
    setConsentGiven(true);
    setShowConsent(false);
    startRecording();
  };

  const deriveDraftTitle = (value: string) => {
    const normalized = value.replace(/\s+/g, ' ').trim();
    if (!normalized) return 'Untitled';
    return normalized.slice(0, 72);
  };

  const buildExportPayload = () => ({
    title: title || deriveDraftTitle(editTranscript || transcriptRef.current),
    date: startedAtRef.current || Date.now(),
    duration_sec: elapsed,
    summary,
    action_items: actions,
    transcript: editTranscript || transcriptRef.current,
  });

  const ensureDraftSession = async (baseTranscript: string) => {
    if (savedSessionIdRef.current) {
      const existing = await window.api.getSession(savedSessionIdRef.current);
      if (existing) {
        await window.api.updateSession({
          ...existing,
          title: existing.title || deriveDraftTitle(baseTranscript),
          started_at: startedAtRef.current,
          ended_at: endedAtRef.current,
          duration_sec: elapsed,
          transcript: baseTranscript,
          summary: existing.summary || '[]',
          action_items: existing.action_items || '[]',
          tags: existing.tags || JSON.stringify(['draft']),
          utterances: latestDiarizationRef.current?.utterances?.length
            ? JSON.stringify(latestDiarizationRef.current.utterances)
            : existing.utterances,
        });
      }
      if (audioBlobRef.current && audioSavedForSessionRef.current !== savedSessionIdRef.current) {
        const audioBuf = await audioBlobRef.current.arrayBuffer();
        await window.api.saveAudio(savedSessionIdRef.current, audioBuf);
        audioSavedForSessionRef.current = savedSessionIdRef.current;
      }
      return savedSessionIdRef.current;
    }

    if (!draftPromiseRef.current) {
      draftPromiseRef.current = (async () => {
        const saved = await window.api.saveSession({
          title: deriveDraftTitle(baseTranscript),
          started_at: startedAtRef.current,
          ended_at: endedAtRef.current,
          duration_sec: elapsed,
          transcript: baseTranscript,
          summary: '[]',
          action_items: '[]',
          tags: JSON.stringify(['draft']),
          utterances: latestDiarizationRef.current?.utterances?.length
            ? JSON.stringify(latestDiarizationRef.current.utterances)
            : undefined,
        } as any);

        savedSessionIdRef.current = saved.id;
        setSavedSessionId(saved.id);

        if (audioBlobRef.current && audioSavedForSessionRef.current !== saved.id) {
          const audioBuf = await audioBlobRef.current.arrayBuffer();
          await window.api.saveAudio(saved.id, audioBuf);
          audioSavedForSessionRef.current = saved.id;
        }

        return saved.id;
      })().finally(() => {
        draftPromiseRef.current = null;
      });
    }

    return draftPromiseRef.current;
  };

  const transcribePendingTail = async (lang: string) => {
    const newChunks = chunksRef.current.slice(lastLiveChunkRef.current);
    if (newChunks.length === 0) return '';
    lastLiveChunkRef.current = chunksRef.current.length;
    const snapshot = new Blob(newChunks, { type: 'audio/webm' });
    const buf = await snapshot.arrayBuffer();
    return window.api.transcribeChunk(buf, lang);
  };

  const copyToClipboard = async (value: string) => {
    if (!value) return;
    await navigator.clipboard.writeText(value);
  };

  const startRecording = async () => {
    setError('');
    setHasSysAudio(false);
    setLiveTranscript('');
    setUtterances([]);
    setIsSessionFinalized(false);
    setExportPath('');
    latestDiarizationRef.current = null;
    isSessionFinalizedRef.current = false;
    audioSavedForSessionRef.current = null;
    diarizationTokenRef.current += 1;
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = micStream;

      let sysStream: MediaStream | null = null;
      try {
        sysStream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: 1, height: 1 } as MediaTrackConstraints,
          audio: true,
        });
        sysStream.getVideoTracks().forEach(tr => tr.stop());
        if (sysStream.getAudioTracks().length > 0) {
          sysStreamRef.current = sysStream;
          setHasSysAudio(true);
        }
      } catch { /* silent */ }

      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const dest = ctx.createMediaStreamDestination();
      const analyser = ctx.createAnalyser();
      // ~21 ms of samples at 48 kHz: enough for a steady RMS, short enough to feel live.
      analyser.fftSize = 1024;
      const micSrc = ctx.createMediaStreamSource(micStream);
      micSrc.connect(analyser);
      micSrc.connect(dest);

      if (sysStream && sysStream.getAudioTracks().length > 0) {
        const sysSrc = ctx.createMediaStreamSource(sysStream);
        sysSrc.connect(analyser);
        sysSrc.connect(dest);
      }

      // The record button samples the level once per drawn frame (readLevel); no React state per frame.
      levelBufRef.current = new Uint8Array(analyser.fftSize);
      analyserRef.current = analyser;

      chunksRef.current = [];
      lastLiveChunkRef.current = 0;
      const recorder = new MediaRecorder(dest.stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.start(100);

      startedAtRef.current = Date.now();
      timerRef.current = setInterval(() => setElapsed(s => s + 1), 1000);
      setState('recording');

      // Real-time transcription every 10 seconds so shorter recordings get a preview sooner.
      const lang = recordingLang || 'auto';
      liveTimerRef.current = setInterval(async () => {
        const from = lastLiveChunkRef.current;
        const newChunks = chunksRef.current.slice(from);
        if (newChunks.length === 0) return;
        lastLiveChunkRef.current = chunksRef.current.length;
        try {
          const snapshot = new Blob(newChunks, { type: 'audio/webm' });
          const buf = await snapshot.arrayBuffer();
          const partial = await window.api.transcribeChunk(buf, lang);
          if (partial) setLiveTranscript(prev => prev ? `${prev} ${partial}` : partial);
        } catch { /* silent — live transcript is best-effort */ }
      }, 10000);
    } catch (e: any) {
      setError(localizeError(e?.message ?? '', t));
    }
  };

  const applyDiarizationResult = async (requestId: number, result: DiarizationResult) => {
    if (diarizationTokenRef.current !== requestId) return;

    latestDiarizationRef.current = result;
    setUtterances(result.utterances ?? []);

    const sessionId = savedSessionIdRef.current;
    if (!sessionId || !result.utterances?.length) return;

    try {
      const session = await window.api.getSession(sessionId);
      if (!session) return;
      await window.api.updateSession({
        ...session,
        utterances: JSON.stringify(result.utterances),
      });
    } catch {
      // Speaker timing enrichment is best-effort.
    }
  };

  const stopRecording = async () => {
    // Capture live transcript before any async ops (accumulated from 10s chunks during recording)
    const capturedLive = liveTranscript;

    timerRef.current && clearInterval(timerRef.current);
    liveTimerRef.current && clearInterval(liveTimerRef.current);
    analyserRef.current = null;
    endedAtRef.current = Date.now();
    setState('transcribing');

    const audioBlob = await new Promise<Blob>(resolve => {
      recorderRef.current!.onstop = () =>
        resolve(new Blob(chunksRef.current, { type: 'audio/webm' }));
      recorderRef.current!.stop();
    });
    audioBlobRef.current = audioBlob;

    micStreamRef.current?.getTracks().forEach(tr => tr.stop());
    sysStreamRef.current?.getTracks().forEach(tr => tr.stop());
    audioCtxRef.current?.close();

    // Free plan: this meeting uses one of today's transcriptions (or stops here at the limit).
    try {
      const allowance = await window.api.startMeetingTranscription();
      onLicenseChange?.(allowance.status);
      if (!allowance.ok) { setState('idle'); return; }
    } catch { /* license check unavailable: the transcribe handlers still enforce the limit */ }

    try {
      const lang = recordingLang || 'auto';
      const arrayBuffer = await audioBlob.arrayBuffer();
      const requestId = ++diarizationTokenRef.current;
      const pendingTailPromise = transcribePendingTail(lang).catch(() => '');

      // AssemblyAI diarization always runs fully in background
      const diarizationPromise = window.api.transcribeAudio(arrayBuffer, lang)
        .then(async result => {
          await applyDiarizationResult(requestId, result);
          return result;
        })
        .catch(() => null);

      if (capturedLive) {
        // Live transcript ready → show immediately, refine with full Whisper in background
        setTranscript(capturedLive);
        setEditTranscript(capturedLive);
        setLiveTranscript('');
        setState('transcribed');
        void ensureDraftSession(capturedLive);
        pendingTailPromise.then(tail => {
          if (!tail || stateRef.current === 'done') return;
          const merged = `${capturedLive} ${tail}`.trim();
          setTranscript(merged);
          if (stateRef.current === 'transcribed') setEditTranscript(merged);
          void ensureDraftSession(merged);
        });
        window.api.transcribeFast(arrayBuffer, lang)
          .then(result => {
            if (result && stateRef.current !== 'done') {
              setTranscript(result);
              if (stateRef.current === 'transcribed') setEditTranscript(result);
              void ensureDraftSession(result);
            }
          })
          .catch(async () => {
            const fallback = await diarizationPromise;
            if (fallback?.transcript && stateRef.current !== 'done') {
              setTranscript(fallback.transcript);
              if (stateRef.current === 'transcribed') setEditTranscript(fallback.transcript);
              void ensureDraftSession(fallback.transcript);
            }
          });
      } else {
        // Short recording: try the final unsent chunk first, then refine in background if needed.
        const immediateTranscript = await pendingTailPromise;
        let initialTranscript = immediateTranscript;

        if (!initialTranscript) {
          try {
            initialTranscript = await window.api.transcribeFast(arrayBuffer, lang);
          } catch {
            const fallback = await diarizationPromise;
            initialTranscript = fallback?.transcript ?? '';
          }
        }

        if (!initialTranscript) {
          throw new Error('Transkripsiyon başarısız: hızlı ve fallback transcript alınamadı.');
        }

        setTranscript(initialTranscript);
        setEditTranscript(initialTranscript);
        setLiveTranscript('');
        setState('transcribed');
        void ensureDraftSession(initialTranscript);
        if (immediateTranscript) {
          window.api.transcribeFast(arrayBuffer, lang)
            .then(result => {
              if (result && result !== initialTranscript && stateRef.current !== 'done') {
                setTranscript(result);
                if (stateRef.current === 'transcribed') setEditTranscript(result);
                void ensureDraftSession(result);
              }
            })
            .catch(async () => {
              const fallback = await diarizationPromise;
              if (fallback?.transcript && fallback.transcript !== initialTranscript && stateRef.current !== 'done') {
                setTranscript(fallback.transcript);
                if (stateRef.current === 'transcribed') setEditTranscript(fallback.transcript);
                void ensureDraftSession(fallback.transcript);
              }
            });
        }
      }
    } catch (e: any) {
      setError(localizeError(e?.message ?? '', t));
      setState('done');
    }
  };

  const processTranscript = async (mode: ProcessMode) => {
    setActiveMode(mode);
    setState('analyzing');
    try {
      const baseTranscript = transcriptRef.current;
      const [draftId, result] = await Promise.all([
        ensureDraftSession(baseTranscript),
        window.api.generateSummary(baseTranscript, mode),
      ]);
      const diarization = latestDiarizationRef.current;
      setTitle(result.title);
      setSummary(result.summary);
      setActions(result.action_items);
      setState('done');
      setEditTranscript(baseTranscript);
      setExportPath('');

      if (draftId) {
        const draft = await window.api.getSession(draftId);
        if (draft) {
          await window.api.updateSession({
            ...draft,
            title: result.title || deriveDraftTitle(baseTranscript),
            started_at: startedAtRef.current,
            ended_at: endedAtRef.current,
            duration_sec: elapsed,
            transcript: baseTranscript,
            summary: JSON.stringify(result.summary),
            action_items: JSON.stringify(result.action_items),
            tags: JSON.stringify(['draft', mode]),
            utterances: diarization?.utterances?.length ? JSON.stringify(diarization.utterances) : draft.utterances,
          });
          setSavedSessionId(draftId);
        }
      }
    } catch (e: any) {
      setError(localizeError(e?.message ?? '', t));
      setState('transcribed');
    }
  };

  const handleTranscriptBlur = async () => {
    if (!savedSessionId || editTranscript === transcript) return;
    setEditSaving(true);
    try {
      const session = await window.api.getSession(savedSessionId);
      if (session) {
        await window.api.updateSession({ ...session, transcript: editTranscript });
        setTranscript(editTranscript);
      }
    } finally {
      setEditSaving(false);
    }
  };

  const finalizeSession = async () => {
    try {
      const sessionId = await ensureDraftSession(editTranscript || transcriptRef.current);
      if (!sessionId) return false;

      setSaveBusy(true);
      const session = await window.api.getSession(sessionId);
      if (!session) return false;
      await window.api.updateSession({
        ...session,
        title: title || deriveDraftTitle(editTranscript || transcriptRef.current),
        started_at: startedAtRef.current,
        ended_at: endedAtRef.current,
        duration_sec: elapsed,
        transcript: editTranscript || transcriptRef.current,
        summary: JSON.stringify(summary),
        action_items: JSON.stringify(actions),
        tags: JSON.stringify(activeMode ? [activeMode] : ['transcript']),
        utterances: latestDiarizationRef.current?.utterances?.length
          ? JSON.stringify(latestDiarizationRef.current.utterances)
          : session.utterances,
      });
      setIsSessionFinalized(true);
      isSessionFinalizedRef.current = true;
      onSessionSaved?.();
      return true;
    } catch (e: any) {
      setError(localizeError(e?.message ?? '', t));
      return false;
    } finally {
      setSaveBusy(false);
    }
  };

  const handleDiscard = async () => {
    if (!window.confirm((t.record as any).discardConfirm)) return;
    if (savedSessionIdRef.current) {
      await window.api.deleteSession(savedSessionIdRef.current);
    }
    reset(true);
  };

  const handleExport = async (format: ExportFormat) => {
    setExportingFormat(format);
    setExportPath('');
    try {
      const filePath = await window.api.exportSession(buildExportPayload(), format);
      setExportPath(filePath);
    } finally {
      setExportingFormat(null);
    }
  };

  const openCopyMenu = (
    e: React.MouseEvent<HTMLTextAreaElement>,
    source: 'preview' | 'editor',
    allText: string,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setCopyMenu({ x: e.clientX, y: e.clientY, source, allText });
  };

  const handleCopySelection = async () => {
    const el = copyMenu?.source === 'preview' ? previewTranscriptRef.current : editorTranscriptRef.current;
    const selected = el ? el.value.slice(el.selectionStart, el.selectionEnd) : '';
    await copyToClipboard(selected || copyMenu?.allText || '');
    setCopyMenu(null);
  };

  const handleSelectAll = () => {
    const el = copyMenu?.source === 'preview' ? previewTranscriptRef.current : editorTranscriptRef.current;
    el?.focus();
    el?.select();
    setCopyMenu(null);
  };

  const reset = (skipDraftCleanup = false) => {
    if (!skipDraftCleanup && savedSessionIdRef.current && !isSessionFinalizedRef.current) {
      void window.api.deleteSession(savedSessionIdRef.current);
    }
    draftPromiseRef.current = null;
    audioSavedForSessionRef.current = null;
    isSessionFinalizedRef.current = false;
    latestDiarizationRef.current = null;
    setIsSessionFinalized(false);
    setSaveBusy(false);
    setExportingFormat(null);
    setExportPath('');
    setCopyMenu(null);
    diarizationTokenRef.current += 1;
    setState('idle');
    setElapsed(0);
    setProcessingElapsed(0);
    setTranscript('');
    setLiveTranscript('');
    setUtterances([]);
    setTitle('');
    setSummary([]);
    setActions([]);
    setError('');
    setActiveMode(null);
    setSavedSessionId(null);
    setEditTranscript('');
    audioBlobRef.current = null;
    savedSessionIdRef.current = null;
  };

  const fmt = (s: number) =>
    `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  const isProcessing = state === 'transcribing' || state === 'analyzing';
  // At the free daily limit only the idle screen changes; a meeting already being processed stays.
  const atLimit = licenseStatus?.type === 'limit' && state === 'idle';
  const freeLeft = licenseStatus?.type === 'free' ? licenseStatus.remainingToday : undefined;

  const MODES: { key: ProcessMode; icon: string }[] = [
    { key: 'summary',       icon: '01' },
    { key: 'action_plan',   icon: '02' },
    { key: 'meeting_notes', icon: '03' },
  ];

  const resultTitle = activeMode === 'meeting_notes'
    ? t.record.results.meetingNotes
    : activeMode === 'action_plan'
      ? t.record.results.actionPlan
      : t.record.results.summary;
  const saveLabel = t.history.save ?? 'Save';
  const copySelectionLabel = (t.record as any).copySelection ?? 'Seçileni kopyala';
  const copyAllLabel = (t.record as any).copyAll ?? 'Tümünü kopyala';
  const selectAllLabel = (t.record as any).selectAll ?? 'Tümünü seç';
  const copyHint = (t.record as any).copyHint ?? 'Ctrl/Cmd yanında sağ tık ile de kopyalayabilirsin.';
  const exportTitle = (t.record as any).downloadsTitle ?? 'Dosya Olarak İndir';
  const exportHint = (t.record as any).downloadsHint ?? 'TXT, MD, PDF veya DOCX olarak dışa aktar.';
  const exportReadyLabel = (t.record as any).downloadsReady ?? 'Dosya oluşturuldu:';

  const readLevel = () => {
    const analyser = analyserRef.current;
    const buf = levelBufRef.current;
    if (!analyser || !buf) return 0;
    analyser.getByteTimeDomainData(buf);
    return levelFromRms(rmsFromTimeDomain(buf));
  };

  // Audio src for saved session
  const audioSrc = savedSessionId ? `velnot://${savedSessionId}` : null;

  return (
    <div style={{ padding: '28px 32px', height: '100%', display: 'flex', flexDirection: 'column', gap: '20px', overflowY: 'auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h1 style={{ fontSize: '24px' }}>{t.record.title}</h1>
          <p style={{ color: 'var(--ink-3)', fontSize: '13px', marginTop: '2px' }}>{t.record.subtitle}</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {freeLeft !== undefined && (
            <div className="quota" role="status">
              <span className="quota-pips" aria-hidden="true">
                {Array.from({ length: licenseStatus?.dailyLimit ?? 2 }, (_, i) => <i key={i} className={i < freeLeft ? 'on' : ''} />)}
              </span>
              {t.record.freeLeft(freeLeft)}
            </div>
          )}
        </div>
      </div>

      {atLimit && (
        <Reveal y={6}>
          <div role="status" className="mod limit-plate">
            <div className="limit-top">
              <span className="engr">{t.record.title}</span>
              <span className="lcd-chip lcd-chip-lg" aria-hidden="true">
                <span className="lcd-chip-v">0<em>/{licenseStatus?.dailyLimit ?? 2}</em></span>
              </span>
            </div>
            <h2>{t.record.trialEnded}</h2>
            <div className="limit-btns">
              <button className="key key-ink" onClick={() => onGetLicense?.()}>{t.record.getLicense}</button>
            </div>
          </div>
        </Reveal>
      )}

      {error && (
        <Reveal y={-4}>
          <div role="alert" style={{ padding: '10px 14px', borderRadius: '8px', background: 'var(--panel-2)', border: '1px solid var(--line-strong)', color: 'var(--danger)', fontSize: '13px' }}>
            {error}
          </div>
        </Reveal>
      )}

      {!atLimit && (
        <div style={{
          ...((state === 'idle' || state === 'recording' || isProcessing)
            ? {}
            : { background: 'var(--panel)', borderRadius: '14px', padding: '28px', border: '1px solid var(--line-strong)' }),
        }}>
          <AutoHeight>
          {/* The instrument: LCD clock + status, L/R bars, VU needle and wave strip, all fed by the real input level. */}
          {(state === 'idle' || state === 'recording' || isProcessing) && (
            <Instrument
              mode={state === 'recording' ? 'recording' : state === 'idle' ? 'idle' : 'busy'}
              elapsed={elapsed}
              status={`${t.record.status[state]}${isProcessing && processingElapsed > 0 ? ` (${processingElapsed}s)` : ''}`}
              lang={lang}
              readLevel={readLevel}
              onRecord={handleStartClick}
              onStop={stopRecording}
              recLabel={t.record.start}
              stopLabel={state === 'recording' || state === 'idle' ? t.record.stop : t.record.processing}
              micOn={state === 'recording'}
              sysOn={state === 'recording' && hasSysAudio}
            />
          )}

          {(state === 'done' || state === 'transcribed') && (
            <div style={{ textAlign: 'center', marginBottom: state === 'transcribed' && !error ? 0 : '22px' }}>
              <div className="lcd-chip lcd-chip-lg"><span className="lcd-chip-v">{fmt(elapsed)}</span></div>
              <div style={{ fontSize: '12px', color: 'var(--ink-3)', marginTop: '8px' }}>{stripLeadingSymbols(t.record.status[state])}</div>
            </div>
          )}

          {/* Live transcript preview during recording */}
          {state === 'recording' && liveTranscript && (
            <div style={{ margin: '16px 0 0', padding: '12px 14px', borderRadius: '8px', background: 'var(--panel-2)', border: '1px solid var(--line-strong)', fontSize: '12px', color: 'var(--ink-2)', lineHeight: '1.6', maxHeight: '80px', overflowY: 'auto' }}>
              {liveTranscript}
              <span style={{ display: 'inline-block', width: '2px', height: '13px', background: 'var(--ink-2)', marginLeft: '2px', animation: 'blink 1s step-end infinite', verticalAlign: 'text-bottom' }} />
            </div>
          )}

          {/* Buttons */}
          {(state === 'done' || (state === 'transcribed' && error)) && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Btn color="var(--cap)" onClick={() => reset()}>{t.record.newRecord}</Btn>
            </div>
          )}
          </AutoHeight>
        </div>
      )}

      {/* Transcript + mode selection */}
      {state === 'transcribed' && !error && (
        <Reveal style={{ display: 'flex', flexDirection: 'column', gap: '14px', flex: 1, minHeight: 0 }}>
          <Card title={t.record.results.transcript}>
            <Printer>
            <textarea
              ref={previewTranscriptRef}
              readOnly
              value={transcript}
              onContextMenu={e => openCopyMenu(e, 'preview', transcript)}
              style={{
                width: '100%', minHeight: '220px', fontSize: '13px', lineHeight: '1.75',
                color: 'var(--ink-2)', background: 'transparent', border: 'none', outline: 'none',
                resize: 'vertical', fontFamily: 'inherit', whiteSpace: 'pre-wrap',
              }}
            />
            </Printer>
            <div style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '6px' }}>{copyHint}</div>
          </Card>

          <div style={{ background: 'var(--panel)', borderRadius: '14px', padding: '20px', border: '1px solid var(--line-strong)' }}>
            <div className="engr" style={{ marginBottom: '14px' }}>
              {t.record.transcriptReady}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
              {MODES.map(m => (
                <button
                  key={m.key}
                  onClick={() => void processTranscript(m.key)}
                  style={{
                    padding: '14px 10px', borderRadius: '10px', border: '1px solid var(--line-strong)',
                    background: 'var(--bg)', color: 'var(--ink)', cursor: 'pointer',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px',
                    transition: 'border-color 0.15s, background 0.15s',
                  }}
                  onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--accent)'; (e.currentTarget as HTMLButtonElement).style.background = 'var(--cap)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--line-strong)'; (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg)'; }}
                >
                  <span className="engr dim" aria-hidden="true">{m.icon}</span>
                  <span style={{ fontSize: '13px', fontWeight: 600 }}>{t.record.modes[m.key].label}</span>
                  <span style={{ fontSize: '11px', color: 'var(--ink-3)' }}>{t.record.modes[m.key].desc}</span>
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '14px', flexWrap: 'wrap' }}>
              <Btn
                color="var(--accent)"
                onClick={() => {
                  void (async () => {
                    const saved = await finalizeSession();
                    if (saved) setState('done');
                  })();
                }}
                disabled={saveBusy || isSessionFinalized}
              >
                {saveBusy ? '...' : saveLabel}
              </Btn>
              <Btn color="var(--cap)" onClick={() => void handleDiscard()} disabled={saveBusy}>
                {(t.record as any).discard}
              </Btn>
            </div>
          </div>
        </Reveal>
      )}

      {/* Results */}
      {transcript && (state === 'done' || state === 'analyzing') && (
        <Reveal style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', flex: 1, minHeight: 0 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <Card title={t.record.results.transcript}>
              <textarea
                ref={editorTranscriptRef}
                value={editTranscript}
                onChange={e => setEditTranscript(e.target.value)}
                onBlur={handleTranscriptBlur}
                onContextMenu={e => openCopyMenu(e, 'editor', editTranscript)}
                style={{
                  width: '100%', minHeight: '200px', fontSize: '13px', lineHeight: '1.75',
                  color: 'var(--ink-2)', background: 'transparent', border: 'none',
                  outline: 'none', resize: 'vertical', fontFamily: 'inherit',
                }}
              />
              {editSaving && <div style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '4px' }}>{t.settings.saving}</div>}
              <div style={{ fontSize: '11px', color: 'var(--ink-3)', marginTop: '6px' }}>{copyHint}</div>
            </Card>

            {/* Audio player */}
            {audioSrc && (
              <div style={{ background: 'var(--panel)', borderRadius: '10px', padding: '12px 14px', border: '1px solid var(--line-strong)' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                  {t.history.audioRecording}
                </div>
                <audio
                  ref={audioRef}
                  src={audioSrc}
                  controls
                  style={{ width: '100%', height: '32px', accentColor: 'var(--accent)' }}
                />
              </div>
            )}

            {/* Utterances for seeking */}
            {utterances.length > 0 && audioRef.current && (
              <div style={{ background: 'var(--panel)', borderRadius: '10px', padding: '12px 14px', border: '1px solid var(--line-strong)', maxHeight: '160px', overflowY: 'auto' }}>
                <div style={{ fontSize: '11px', color: 'var(--ink-3)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '8px' }}>
                  {t.history.speakerTimeline}
                </div>
                {utterances.map((u, i) => (
                  <div
                    key={i}
                    onClick={() => { if (audioRef.current) audioRef.current.currentTime = u.start / 1000; }}
                    style={{ fontSize: '12px', color: 'var(--ink-2)', padding: '4px 0', cursor: 'pointer', lineHeight: '1.5', borderBottom: '1px solid var(--line-strong)' }}
                    onMouseEnter={e => (e.currentTarget.style.color = 'var(--ink)')}
                    onMouseLeave={e => (e.currentTarget.style.color = 'var(--ink-2)')}
                  >
                    <span style={{ color: 'var(--accent)', fontWeight: 600 }}>{u.speaker}:</span> {u.text}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {title && (
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--ink)', padding: '0 2px' }}>{title}</div>
            )}
            {summary.length > 0 && (
              <Reveal><Card title={resultTitle}>
                <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  {summary.map((item, i) => (
                    <li key={i} style={{ fontSize: '13px', color: 'var(--ink)', display: 'flex', gap: '8px', lineHeight: '1.5' }}>
                      <span style={{ color: 'var(--accent)', flexShrink: 0, marginTop: '2px' }}>•</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </Card></Reveal>
            )}
            {actions.length > 0 && (
              <Reveal><Card title={t.record.results.actions}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {actions.map((a, i) => (
                    <div key={i} style={{ background: 'var(--bg)', borderRadius: '8px', padding: '10px 12px', border: '1px solid var(--line-strong)', fontSize: '12px' }}>
                      <div style={{ color: 'var(--ink)', marginBottom: '4px', fontWeight: 500 }}>{a.task}</div>
                      <span style={{ color: 'var(--ink-2)' }}>{a.owner}</span>
                      <span style={{ color: 'var(--ink-4)' }}> · </span>
                      <span style={{ color: 'var(--ink-3)' }}>{a.deadline}</span>
                    </div>
                  ))}
                </div>
              </Card></Reveal>
            )}
            {state === 'done' && (
              <Card title={exportTitle}>
                <div style={{ fontSize: '12px', color: 'var(--ink-3)', marginBottom: '12px', lineHeight: '1.6' }}>{exportHint}</div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {(['txt', 'md', 'pdf', 'docx'] as ExportFormat[]).map(format => (
                    <button
                      key={format}
                      onClick={() => void handleExport(format)}
                      disabled={exportingFormat !== null}
                      style={{
                        padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--line-strong)',
                        background: 'var(--bg)', color: 'var(--ink)', fontSize: '12px', cursor: exportingFormat ? 'not-allowed' : 'pointer',
                        opacity: exportingFormat && exportingFormat !== format ? 0.5 : 1,
                      }}
                    >
                      {exportingFormat === format ? '...' : format.toUpperCase()}
                    </button>
                  ))}
                </div>
                {exportPath && (
                  <div style={{ fontSize: '11px', color: 'var(--accent)', marginTop: '12px', lineHeight: '1.6', wordBreak: 'break-all' }}>
                    {exportReadyLabel} {exportPath}
                  </div>
                )}
              </Card>
            )}
            {state === 'done' && (
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <Btn color="var(--accent)" onClick={() => void finalizeSession()} disabled={saveBusy || isSessionFinalized}>
                  {isSessionFinalized ? t.record.savedToHistory : saveLabel}
                </Btn>
                <Btn color="var(--cap)" onClick={() => void handleDiscard()} disabled={saveBusy}>
                  {(t.record as any).discard}
                </Btn>
              </div>
            )}
            {state === 'done' && isSessionFinalized && (
              <Reveal y={-4}>
                <div role="status" style={{ fontSize: '12px', color: 'var(--ink)', padding: '8px 12px', background: 'rgba(236,233,227,0.08)', borderRadius: '8px', border: '1px solid rgba(236,233,227,0.2)' }}>
                  {t.record.savedToHistory}
                </div>
              </Reveal>
            )}
          </div>
        </Reveal>
      )}

      <Pop
        open={!!copyMenu}
        origin="0% 0%"
        from={{ scale: 0.94, y: -4 }}
        className="vn-pop"
        role="menu"
        onClick={e => e.stopPropagation()}
        style={{
            position: 'fixed',
            zIndex: 1000,
            top: lastCopyMenu.current?.y ?? 0,
            left: lastCopyMenu.current?.x ?? 0,
            background: 'var(--cap)',
            border: '1px solid var(--line-strong)',
            borderRadius: '8px',
            padding: '4px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
            minWidth: '170px',
          }}
        >
          <button role="menuitem" onClick={() => void handleCopySelection()} style={ctxMenuItemStyle}>{copySelectionLabel}</button>
          <button role="menuitem" onClick={() => void copyToClipboard(lastCopyMenu.current?.allText ?? '').then(() => setCopyMenu(null))} style={ctxMenuItemStyle}>{copyAllLabel}</button>
          <button role="menuitem" onClick={handleSelectAll} style={ctxMenuItemStyle}>{selectAllLabel}</button>
      </Pop>

      <style>{`
        @keyframes blink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }
      `}</style>

      {/* Consent Modal */}
      <Dialog open={showConsent} onClose={() => setShowConsent(false)} labelledBy="vn-consent-title">
          <div style={{ padding: '28px 32px' }}>
            <div id="vn-consent-title" style={{ fontSize: '18px', fontWeight: 700, marginBottom: '14px', color: 'var(--ink)' }}>
              ⚠️ {(t as any).consent.title}
            </div>
            <p style={{ fontSize: '13px', color: 'var(--ink-2)', lineHeight: '1.75', marginBottom: '20px' }}>
              {(t as any).consent.body}
            </p>
            <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer', marginBottom: '24px' }}>
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={e => setConsentChecked(e.target.checked)}
                style={{ marginTop: '2px', accentColor: 'var(--accent)', width: '16px', height: '16px', flexShrink: 0 }}
              />
              <span style={{ fontSize: '13px', color: 'var(--ink)', lineHeight: '1.6' }}>
                {(t as any).consent.checkbox}
              </span>
            </label>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowConsent(false)}
                style={{ padding: '8px 18px', borderRadius: '8px', border: '1px solid var(--line-strong)', background: 'transparent', color: 'var(--ink-2)', fontSize: '13px', cursor: 'pointer' }}
              >
                {(t as any).consent.decline}
              </button>
              <button
                onClick={handleConsentAccept}
                disabled={!consentChecked}
                style={{
                  padding: '8px 18px', borderRadius: '8px', border: 'none',
                  background: consentChecked ? 'var(--accent)' : 'var(--ink-4)', color: 'var(--on-accent)',
                  fontSize: '13px', fontWeight: 600,
                  cursor: consentChecked ? 'pointer' : 'not-allowed',
                  opacity: consentChecked ? 1 : 0.5,
                }}
              >
                {(t as any).consent.accept}
              </button>
            </div>
          </div>
      </Dialog>
    </div>
  );
}

function Btn({ children, color, onClick, disabled }: {
  children: React.ReactNode; color: string; onClick: () => void; disabled?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      padding: '9px 22px', borderRadius: '9px', border: 'none',
      background: color, color: color === 'var(--accent)' ? 'var(--on-accent)' : 'var(--ink)', fontSize: '13px', fontWeight: 600,
      boxShadow: '0 0 0 1px rgba(0,0,0,.6), 0 1px 0 rgba(255,255,255,.06) inset',
      cursor: disabled ? 'not-allowed' : 'pointer', opacity: disabled ? 0.5 : 1,
    }}>
      {children}
    </button>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ background: 'var(--panel)', borderRadius: '12px', padding: '18px 20px', border: '1px solid var(--line-strong)' }}>
      <div className="engr" style={{ marginBottom: '12px' }}>
        {title}
      </div>
      {children}
    </div>
  );
}

const ctxMenuItemStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  border: 'none',
  background: 'transparent',
  color: 'var(--ink)',
  textAlign: 'left',
  borderRadius: '6px',
  cursor: 'pointer',
  fontSize: '12px',
};
