import { describe, expect, it } from 'vitest';
import { levelFromRms, ringForLevel, rmsFromTimeDomain, stripLeadingSymbols, LEVEL_CEIL_DB, LEVEL_FLOOR_DB } from './level';

describe('audio level', () => {
  it('silence (128) has zero RMS and zero level', () => {
    const buf = new Uint8Array(1024).fill(128);
    expect(rmsFromTimeDomain(buf)).toBe(0);
    expect(levelFromRms(0)).toBe(0);
    expect(rmsFromTimeDomain(new Uint8Array(0))).toBe(0);
  });

  it('a full-scale square wave reads as RMS ~1 and level 1', () => {
    const buf = Uint8Array.from({ length: 512 }, (_, i) => (i % 2 ? 0 : 255));
    expect(rmsFromTimeDomain(buf)).toBeGreaterThan(0.99);
    expect(levelFromRms(rmsFromTimeDomain(buf))).toBe(1);
  });

  it('maps the dB window linearly and clamps outside it', () => {
    const at = (db: number) => levelFromRms(10 ** (db / 20));
    expect(at(LEVEL_FLOOR_DB - 10)).toBe(0);
    expect(at(LEVEL_CEIL_DB + 3)).toBe(1);
    expect(at((LEVEL_FLOOR_DB + LEVEL_CEIL_DB) / 2)).toBeCloseTo(0.5, 6);
    expect(levelFromRms(NaN)).toBe(0);
  });

  it('ring grows and brightens with level, clamped to 0..1', () => {
    expect(ringForLevel(0)).toEqual({ scale: 1, opacity: 0.18 });
    expect(ringForLevel(2)).toEqual(ringForLevel(1));
    expect(ringForLevel(-1)).toEqual(ringForLevel(0));
    expect(ringForLevel(0.5).scale).toBeCloseTo(1.17, 6);
  });

  it('strips leading glyphs from translated labels, in every script', () => {
    expect(stripLeadingSymbols('⏺  Kaydı Başlat')).toBe('Kaydı Başlat');
    expect(stripLeadingSymbols('⏹  停止并转录')).toBe('停止并转录');
    expect(stripLeadingSymbols('⏳  جارٍ المعالجة...')).toBe('جارٍ المعالجة...');
    expect(stripLeadingSymbols('Start')).toBe('Start');
  });
});
