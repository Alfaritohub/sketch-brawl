import { DRAW_SIZE, type PresetId } from '@sketch-brawl/shared';
import type { LocalFighterBlueprint } from './drawingEditor';

export function drawPresetOnBlueprint(bp: LocalFighterBlueprint, presetName: PresetId): void {
  const bCtx = bp.bodyCanvas.getContext('2d')!;
  const wCtx = bp.weaponCanvas.getContext('2d')!;
  const pCtx = bp.projCanvas.getContext('2d')!;
  bCtx.clearRect(0, 0, DRAW_SIZE, DRAW_SIZE);
  wCtx.clearRect(0, 0, DRAW_SIZE, DRAW_SIZE);
  pCtx.clearRect(0, 0, DRAW_SIZE, DRAW_SIZE);

  const primary = bp.id === 0 ? '#38bdf8' : '#fb7185';
  const dark = bp.id === 0 ? '#0369a1' : '#be123c';
  const gold = '#facc15';

  bCtx.lineCap = 'round'; bCtx.lineJoin = 'round';
  wCtx.lineCap = 'round'; wCtx.lineJoin = 'round';
  pCtx.lineCap = 'round'; pCtx.lineJoin = 'round';

  if (presetName === 'douma') {
    bCtx.fillStyle = '#251a30';
    bCtx.beginPath();
    bCtx.moveTo(56, 56); bCtx.lineTo(100, 56); bCtx.lineTo(108, 118); bCtx.lineTo(44, 118);
    bCtx.closePath(); bCtx.fill();

    bCtx.fillStyle = '#c9c4bc';
    bCtx.beginPath();
    bCtx.moveTo(58, 92); bCtx.lineTo(98, 92); bCtx.lineTo(104, 140); bCtx.lineTo(84, 140);
    bCtx.lineTo(78, 112); bCtx.lineTo(72, 140); bCtx.lineTo(52, 140);
    bCtx.closePath(); bCtx.fill();
    bCtx.strokeStyle = '#9ca3af'; bCtx.lineWidth = 2;
    bCtx.beginPath();
    bCtx.moveTo(64, 96); bCtx.lineTo(60, 138);
    bCtx.moveTo(92, 96); bCtx.lineTo(96, 138);
    bCtx.stroke();

    bCtx.fillStyle = '#0f172a';
    bCtx.fillRect(54, 136, 18, 10);
    bCtx.fillRect(86, 136, 18, 10);

    bCtx.fillStyle = '#9f2a35';
    bCtx.beginPath();
    bCtx.roundRect(62, 54, 34, 38, 8); bCtx.fill();
    bCtx.fillStyle = '#0f172a';
    bCtx.fillRect(70, 50, 18, 11);
    bCtx.fillStyle = '#f8fafc';
    bCtx.fillRect(60, 88, 38, 7);

    bCtx.fillStyle = '#d1b6db';
    bCtx.fillRect(57, 56, 7, 58);
    bCtx.fillRect(92, 56, 7, 58);
    bCtx.fillStyle = '#251a30';
    for (let y = 62; y < 108; y += 11) {
      bCtx.fillRect(59, y, 3, 5);
      bCtx.fillRect(94, y, 3, 5);
    }

    bCtx.fillStyle = '#e8dfc5';
    bCtx.beginPath();
    bCtx.moveTo(56, 38); bCtx.lineTo(44, 32); bCtx.lineTo(54, 46);
    bCtx.lineTo(46, 54); bCtx.lineTo(62, 50);
    bCtx.lineTo(96, 50); bCtx.lineTo(106, 40); bCtx.lineTo(98, 28);
    bCtx.closePath(); bCtx.fill();

    bCtx.fillStyle = '#f5e6d8';
    bCtx.beginPath(); bCtx.arc(79, 36, 16, 0, Math.PI * 2); bCtx.fill();

    bCtx.fillStyle = '#fbbf24';
    bCtx.fillRect(80, 32, 6, 5);
    bCtx.fillStyle = '#ec4899';
    bCtx.fillRect(82, 33, 2, 2);
    bCtx.strokeStyle = '#0f172a'; bCtx.lineWidth = 2;
    bCtx.beginPath(); bCtx.moveTo(78, 43); bCtx.quadraticCurveTo(84, 46, 90, 42); bCtx.stroke();

    bCtx.fillStyle = '#2b1e35';
    bCtx.beginPath();
    bCtx.moveTo(56, 24); bCtx.lineTo(62, 8); bCtx.lineTo(79, 14); bCtx.lineTo(96, 8); bCtx.lineTo(102, 24);
    bCtx.closePath(); bCtx.fill();
    bCtx.strokeStyle = '#eab308'; bCtx.lineWidth = 3;
    bCtx.stroke();
    bCtx.strokeStyle = '#140e1a'; bCtx.lineWidth = 4;
    bCtx.beginPath();
    bCtx.moveTo(60, 22); bCtx.quadraticCurveTo(50, 48, 46, 68);
    bCtx.moveTo(98, 22); bCtx.quadraticCurveTo(106, 46, 108, 62);
    bCtx.stroke();

    wCtx.fillStyle = '#facc15';
    wCtx.beginPath();
    wCtx.moveTo(96, 76);
    wCtx.arc(96, 76, 50, -0.68, 0.52);
    wCtx.closePath(); wCtx.fill();
    wCtx.strokeStyle = '#92400e'; wCtx.lineWidth = 3;
    wCtx.stroke();
    wCtx.strokeStyle = '#38bdf8'; wCtx.lineWidth = 3;
    wCtx.beginPath();
    wCtx.moveTo(96, 76); wCtx.lineTo(140, 56);
    wCtx.moveTo(96, 76); wCtx.lineTo(144, 72);
    wCtx.moveTo(96, 76); wCtx.lineTo(138, 92);
    wCtx.stroke();

    pCtx.fillStyle = '#67e8f9';
    pCtx.beginPath();
    pCtx.moveTo(80, 46); pCtx.lineTo(94, 72); pCtx.lineTo(118, 80);
    pCtx.lineTo(94, 88); pCtx.lineTo(80, 114); pCtx.lineTo(66, 88);
    pCtx.lineTo(42, 80); pCtx.lineTo(66, 72);
    pCtx.closePath(); pCtx.fill();
    pCtx.fillStyle = '#f0f9ff';
    pCtx.beginPath(); pCtx.arc(80, 80, 11, 0, Math.PI * 2); pCtx.fill();
  } else if (presetName === 'samurai') {
    // Ronin Carmesí — Kasa straw hat, crimson haori, katana, wind crescent
    bCtx.fillStyle = '#1e293b';
    bCtx.fillRect(58, 96, 16, 46);
    bCtx.fillRect(86, 96, 16, 46);
    bCtx.fillStyle = '#b91c1c';
    bCtx.beginPath(); bCtx.roundRect(50, 52, 58, 50, 10); bCtx.fill();
    bCtx.fillStyle = '#0f172a';
    bCtx.fillRect(52, 88, 54, 8);
    bCtx.fillStyle = '#f8fafc';
    bCtx.fillRect(72, 52, 14, 36);
    bCtx.fillStyle = '#fed7aa';
    bCtx.beginPath(); bCtx.arc(80, 38, 15, 0, Math.PI * 2); bCtx.fill();
    // Kasa conical hat
    bCtx.fillStyle = '#d97706';
    bCtx.beginPath(); bCtx.moveTo(38, 30); bCtx.lineTo(80, 8); bCtx.lineTo(122, 30); bCtx.closePath(); bCtx.fill();
    bCtx.strokeStyle = '#fef08a'; bCtx.lineWidth = 3; bCtx.stroke();

    // Long curved katana
    wCtx.strokeStyle = '#f8fafc'; wCtx.lineWidth = 7;
    wCtx.beginPath(); wCtx.moveTo(96, 80); wCtx.quadraticCurveTo(130, 68, 154, 48); wCtx.stroke();
    wCtx.strokeStyle = '#ef4444'; wCtx.lineWidth = 5;
    wCtx.beginPath(); wCtx.moveTo(92, 68); wCtx.lineTo(100, 92); wCtx.stroke();

    // Crimson wind crescent projectile
    pCtx.fillStyle = '#ef4444';
    pCtx.beginPath();
    pCtx.arc(76, 80, 30, -1.1, 1.1);
    pCtx.quadraticCurveTo(84, 80, 76 + Math.cos(1.1) * 30, 80 - Math.sin(1.1) * 30);
    pCtx.closePath(); pCtx.fill();
    pCtx.strokeStyle = '#fef08a'; pCtx.lineWidth = 3; pCtx.stroke();
  } else if (presetName === 'mage') {
    // Mago Arcano — Pointed hat, indigo cloak, crystal staff, arcane star
    bCtx.fillStyle = '#312e81';
    bCtx.beginPath();
    bCtx.moveTo(56, 54); bCtx.lineTo(104, 54); bCtx.lineTo(112, 140); bCtx.lineTo(48, 140);
    bCtx.closePath(); bCtx.fill();
    bCtx.strokeStyle = '#a855f7'; bCtx.lineWidth = 4;
    bCtx.beginPath(); bCtx.moveTo(80, 56); bCtx.lineTo(80, 138); bCtx.stroke();
    bCtx.fillStyle = '#0f172a';
    bCtx.beginPath(); bCtx.arc(80, 40, 16, 0, Math.PI * 2); bCtx.fill();
    bCtx.fillStyle = '#38bdf8';
    bCtx.fillRect(78, 36, 6, 5); bCtx.fillRect(88, 36, 5, 5);
    // Pointed wizard hat
    bCtx.fillStyle = '#4c1d95';
    bCtx.beginPath(); bCtx.moveTo(46, 30); bCtx.lineTo(114, 30); bCtx.lineTo(74, 4); bCtx.closePath(); bCtx.fill();
    bCtx.strokeStyle = '#facc15'; bCtx.lineWidth = 3; bCtx.stroke();

    // Arcane crystal staff
    wCtx.strokeStyle = '#92400e'; wCtx.lineWidth = 7;
    wCtx.beginPath(); wCtx.moveTo(98, 92); wCtx.lineTo(142, 48); wCtx.stroke();
    wCtx.fillStyle = '#c084fc';
    wCtx.beginPath(); wCtx.arc(146, 44, 13, 0, Math.PI * 2); wCtx.fill();
    wCtx.fillStyle = '#f0f9ff';
    wCtx.beginPath(); wCtx.arc(146, 44, 5, 0, Math.PI * 2); wCtx.fill();

    // Arcane orb projectile
    pCtx.fillStyle = '#a855f7';
    pCtx.beginPath(); pCtx.arc(80, 80, 22, 0, Math.PI * 2); pCtx.fill();
    pCtx.strokeStyle = '#38bdf8'; pCtx.lineWidth = 4; pCtx.stroke();
    pCtx.fillStyle = '#fef08a';
    pCtx.beginPath(); pCtx.arc(80, 80, 9, 0, Math.PI * 2); pCtx.fill();
  } else if (presetName === 'cyber') {
    // Ciber-Espadachín — Neon visor exo-suit, plasma blade, laser pulse
    bCtx.fillStyle = '#0f172a';
    bCtx.fillRect(58, 96, 15, 46); bCtx.fillRect(87, 96, 15, 46);
    bCtx.fillStyle = '#1e293b';
    bCtx.beginPath(); bCtx.roundRect(52, 52, 56, 48, 10); bCtx.fill();
    bCtx.strokeStyle = '#22d3ee'; bCtx.lineWidth = 4;
    bCtx.strokeRect(58, 60, 44, 28);
    bCtx.fillStyle = '#0f172a';
    bCtx.beginPath(); bCtx.arc(80, 36, 19, 0, Math.PI * 2); bCtx.fill();
    // Glowing neon visor
    bCtx.fillStyle = '#22d3ee';
    bCtx.fillRect(74, 30, 24, 9);
    bCtx.fillStyle = '#ec4899';
    bCtx.fillRect(58, 22, 12, 6);

    // Plasma energy blade
    wCtx.strokeStyle = '#22d3ee'; wCtx.lineWidth = 10;
    wCtx.beginPath(); wCtx.moveTo(100, 78); wCtx.lineTo(154, 54); wCtx.stroke();
    wCtx.strokeStyle = '#ffffff'; wCtx.lineWidth = 4;
    wCtx.beginPath(); wCtx.moveTo(102, 77); wCtx.lineTo(152, 55); wCtx.stroke();
    wCtx.fillStyle = '#ec4899'; wCtx.fillRect(94, 70, 12, 16);

    // Dual neon laser pulse
    pCtx.fillStyle = '#22d3ee';
    pCtx.beginPath(); pCtx.roundRect(48, 72, 64, 16, 8); pCtx.fill();
    pCtx.fillStyle = '#ffffff';
    pCtx.beginPath(); pCtx.roundRect(56, 77, 48, 6, 3); pCtx.fill();
  } else if (presetName === 'reaper') {
    // Segador Espectral — Dark tattered hood, glowing eyes, giant scythe, soul skull
    bCtx.fillStyle = '#111827';
    bCtx.beginPath();
    bCtx.moveTo(54, 48); bCtx.lineTo(106, 48); bCtx.lineTo(114, 138);
    bCtx.lineTo(94, 126); bCtx.lineTo(80, 142); bCtx.lineTo(66, 126); bCtx.lineTo(46, 138);
    bCtx.closePath(); bCtx.fill();
    bCtx.fillStyle = '#1f2937';
    bCtx.beginPath(); bCtx.arc(80, 36, 20, 0, Math.PI * 2); bCtx.fill();
    bCtx.fillStyle = '#030712';
    bCtx.beginPath(); bCtx.arc(83, 38, 12, 0, Math.PI * 2); bCtx.fill();
    bCtx.fillStyle = '#4ade80';
    bCtx.fillRect(80, 35, 5, 5); bCtx.fillRect(88, 35, 5, 5);

    // Giant spectral scythe
    wCtx.strokeStyle = '#64748b'; wCtx.lineWidth = 7;
    wCtx.beginPath(); wCtx.moveTo(96, 110); wCtx.lineTo(140, 36); wCtx.stroke();
    wCtx.fillStyle = '#4ade80';
    wCtx.beginPath();
    wCtx.moveTo(138, 34); wCtx.quadraticCurveTo(160, 56, 132, 86); wCtx.quadraticCurveTo(144, 58, 128, 44);
    wCtx.closePath(); wCtx.fill();

    // Spectral soul flame projectile
    pCtx.fillStyle = '#22c55e';
    pCtx.beginPath(); pCtx.arc(80, 80, 22, 0, Math.PI * 2); pCtx.fill();
    pCtx.fillStyle = '#052e16';
    pCtx.fillRect(72, 74, 6, 7); pCtx.fillRect(84, 74, 6, 7);
    pCtx.fillStyle = '#bbf7d0';
    pCtx.beginPath(); pCtx.arc(80, 62, 6, 0, Math.PI * 2); pCtx.fill();
  } else if (presetName === 'knight') {
    bCtx.fillStyle = dark; bCtx.fillRect(58, 96, 16, 46); bCtx.fillRect(86, 96, 16, 46);
    bCtx.fillStyle = primary; bCtx.beginPath(); bCtx.roundRect(52, 54, 56, 52, 12); bCtx.fill();
    bCtx.fillStyle = '#f8fafc'; bCtx.beginPath(); bCtx.arc(80, 38, 22, 0, Math.PI * 2); bCtx.fill();
    bCtx.fillStyle = '#0f172a'; bCtx.fillRect(76, 31, 22, 9);
    bCtx.fillStyle = gold; bCtx.beginPath(); bCtx.moveTo(64, 18); bCtx.quadraticCurveTo(80, 2, 96, 18); bCtx.fill();

    wCtx.strokeStyle = '#e2e8f0'; wCtx.lineWidth = 11;
    wCtx.beginPath(); wCtx.moveTo(108, 78); wCtx.lineTo(152, 56); wCtx.stroke();
    wCtx.strokeStyle = gold; wCtx.lineWidth = 6;
    wCtx.beginPath(); wCtx.moveTo(104, 64); wCtx.lineTo(110, 92); wCtx.stroke();

    pCtx.fillStyle = '#38bdf8';
    pCtx.beginPath(); pCtx.moveTo(52, 60); pCtx.quadraticCurveTo(106, 80, 52, 100); pCtx.lineTo(72, 80); pCtx.closePath(); pCtx.fill();
    pCtx.strokeStyle = '#e0f2fe'; pCtx.lineWidth = 3; pCtx.stroke();
  } else if (presetName === 'titan') {
    bCtx.fillStyle = dark; bCtx.fillRect(46, 98, 24, 48); bCtx.fillRect(90, 98, 24, 48);
    bCtx.fillStyle = primary; bCtx.beginPath(); bCtx.roundRect(38, 38, 84, 72, 16); bCtx.fill();
    bCtx.fillStyle = gold; bCtx.fillRect(76, 50, 34, 14);
    bCtx.fillStyle = '#0f172a'; bCtx.fillRect(88, 53, 14, 8);

    wCtx.strokeStyle = '#94a3b8'; wCtx.lineWidth = 8;
    wCtx.beginPath(); wCtx.moveTo(96, 76); wCtx.lineTo(136, 52); wCtx.stroke();
    wCtx.fillStyle = '#f97316'; wCtx.beginPath(); wCtx.roundRect(122, 24, 32, 52, 8); wCtx.fill();
    wCtx.strokeStyle = gold; wCtx.lineWidth = 4; wCtx.strokeRect(124, 28, 28, 44);

    pCtx.fillStyle = '#f97316'; pCtx.beginPath(); pCtx.arc(80, 80, 24, 0, Math.PI * 2); pCtx.fill();
    pCtx.fillStyle = gold; pCtx.beginPath(); pCtx.arc(80, 80, 11, 0, Math.PI * 2); pCtx.fill();
  } else if (presetName === 'ninja') {
    bCtx.strokeStyle = '#1e293b'; bCtx.lineWidth = 13;
    bCtx.beginPath(); bCtx.moveTo(74, 96); bCtx.lineTo(64, 142); bCtx.moveTo(86, 96); bCtx.lineTo(96, 142); bCtx.stroke();
    bCtx.fillStyle = '#0f172a'; bCtx.beginPath(); bCtx.roundRect(62, 54, 36, 48, 10); bCtx.fill();
    bCtx.strokeStyle = primary; bCtx.lineWidth = 9;
    bCtx.beginPath(); bCtx.moveTo(92, 58); bCtx.lineTo(54, 58); bCtx.lineTo(34, 70); bCtx.stroke();
    bCtx.fillStyle = '#0f172a'; bCtx.beginPath(); bCtx.arc(80, 38, 18, 0, Math.PI * 2); bCtx.fill();
    bCtx.fillStyle = '#fde68a'; bCtx.fillRect(78, 32, 18, 8);

    wCtx.strokeStyle = primary; wCtx.lineWidth = 7;
    wCtx.beginPath(); wCtx.moveTo(96, 68); wCtx.quadraticCurveTo(128, 52, 150, 62); wCtx.stroke();
    wCtx.strokeStyle = '#f8fafc'; wCtx.lineWidth = 4;
    wCtx.beginPath(); wCtx.moveTo(98, 82); wCtx.lineTo(142, 86); wCtx.stroke();

    pCtx.fillStyle = '#e2e8f0';
    pCtx.beginPath();
    pCtx.moveTo(80, 50); pCtx.lineTo(90, 70); pCtx.lineTo(110, 80); pCtx.lineTo(90, 90);
    pCtx.lineTo(80, 110); pCtx.lineTo(70, 90); pCtx.lineTo(50, 80); pCtx.lineTo(70, 70);
    pCtx.closePath(); pCtx.fill();
    pCtx.fillStyle = '#0f172a'; pCtx.beginPath(); pCtx.arc(80, 80, 6, 0, Math.PI * 2); pCtx.fill();
  } else {
    bCtx.fillStyle = dark; bCtx.fillRect(56, 96, 18, 46); bCtx.fillRect(86, 96, 18, 46);
    bCtx.fillStyle = primary; bCtx.beginPath(); bCtx.roundRect(50, 52, 60, 50, 14); bCtx.fill();
    bCtx.fillStyle = '#fed7aa'; bCtx.beginPath(); bCtx.arc(80, 35, 20, 0, Math.PI * 2); bCtx.fill();
    bCtx.fillStyle = '#ef4444'; bCtx.fillRect(58, 23, 44, 8);
    bCtx.beginPath(); bCtx.moveTo(58, 27); bCtx.lineTo(38, 36); bCtx.lineTo(44, 42); bCtx.fill();

    wCtx.fillStyle = '#ef4444'; wCtx.beginPath(); wCtx.arc(128, 72, 22, 0, Math.PI * 2); wCtx.fill();
    wCtx.fillStyle = gold; wCtx.fillRect(96, 64, 16, 16);

    pCtx.fillStyle = '#38bdf8'; pCtx.beginPath(); pCtx.arc(82, 80, 22, 0, Math.PI * 2); pCtx.fill();
    pCtx.fillStyle = '#f8fafc'; pCtx.beginPath(); pCtx.arc(88, 80, 11, 0, Math.PI * 2); pCtx.fill();
  }

  bp.bodyHistory = [bCtx.getImageData(0, 0, DRAW_SIZE, DRAW_SIZE)];
  bp.weaponHistory = [wCtx.getImageData(0, 0, DRAW_SIZE, DRAW_SIZE)];
  bp.projHistory = [pCtx.getImageData(0, 0, DRAW_SIZE, DRAW_SIZE)];
}
