import { PixelArt } from '../pixel';
import { PAL } from '../palette';

/** 16x16 inventory icons. */
export function drawIcon(id: string): PixelArt {
  const p = new PixelArt(16, 16);
  switch (id) {
    case 'hex_chitin':
      p.poly([[2, 8], [5, 2], [11, 2], [14, 8], [11, 14], [5, 14]], { light: '#8fd3d8', base: '#3f6a7a', dark: '#1b2b3a' });
      p.poly([[5, 8], [7, 5], [10, 5], [11, 8], [10, 11], [7, 11]], '#2f5566');
      break;
    case 'razor_talon':
      p.poly([[3, 14], [6, 6], [11, 2], [13, 3], [9, 7], [6, 14]], { light: '#ffe0a0', base: PAL.amber, dark: PAL.amberDim });
      p.set(7, 9, '#fff').set(9, 6, '#fff');
      break;
    case 'scythe_shard':
      p.poly([[3, 13], [12, 3], [14, 4], [6, 14]], { light: '#ffffff', base: '#a9c6cc', dark: '#5a6a72' });
      break;
    case 'optical_membrane':
      p.poly([[8, 14], [2, 6], [5, 2], [11, 2], [14, 6]], { light: '#7ff8ea', base: '#3fd6c8', dark: '#1a7a78' });
      for (const [x, y] of [[4, 6], [8, 3], [12, 6]]) p.set(x, y, PAL.lime);
      break;
    case 'phase_lens':
      p.ellipse(8, 8, 6, 6, { light: '#ffd6f6', base: PAL.magenta, dark: PAL.magentaDim, hi: '#ffffff' });
      p.ellipse(8, 8, 2.5, 2.5, '#2a0a28');
      p.set(9, 7, PAL.cyan);
      break;
    case 'pristine_scythe':
      p.poly([[1, 14], [11, 4], [14, 2], [15, 5], [12, 8], [3, 15]], { light: '#ffffff', base: '#bfeff0', dark: '#5fa3a8' });
      p.set(13, 3, PAL.lime);
      break;
    case 'neural_core':
      p.ellipse(8, 8, 6.5, 6.5, '#a9c6cc');
      p.ellipse(8, 8, 5, 5, { light: '#eaffd0', base: PAL.lime, dark: PAL.limeDim, hi: '#ffffff' });
      p.line(5, 8, 11, 8, '#2a5a10', 1).line(8, 5, 8, 11, '#2a5a10', 1);
      break;
    case 'optical_fragment':
      p.poly([[3, 12], [5, 4], [9, 3], [8, 9]], { light: '#7ff8ea', base: '#3fd6c8', dark: '#1a7a78' });
      p.poly([[9, 13], [11, 6], [14, 8], [13, 13]], { light: '#7ff8ea', base: '#3fd6c8', dark: '#1a7a78' });
      p.set(6, 6, PAL.lime).set(12, 9, PAL.lime);
      break;
    case 'reinforced_chitin':
      p.poly([[1, 9], [4, 3], [9, 3], [12, 9], [9, 15], [4, 15]], { light: '#d8fbfc', base: '#7fb8bc', dark: '#3f7280' });
      p.poly([[6, 7], [9, 1], [13, 1], [15, 6], [12, 11], [8, 11]], { light: '#8fd3d8', base: '#3f6a7a', dark: '#1b2b3a' });
      break;
    case 'phase_membrane':
      p.poly([[2, 10], [6, 3], [12, 2], [14, 8], [10, 14], [4, 14]], { light: '#ffd6f6', base: '#c040b0', dark: PAL.magentaDim });
      p.line(4, 11, 12, 4, '#ffffff', 1);
      p.set(7, 9, PAL.cyan).set(11, 6, PAL.cyan);
      break;
    case 'rift_hide':
      p.poly([[2, 4], [13, 3], [14, 12], [3, 13]], { light: '#c06a3a', base: '#7a3a24', dark: '#3a1a14' });
      for (let i = 0; i < 4; i++) p.line(4 + i * 3, 5, 3 + i * 3, 11, '#3a1a14', 1);
      break;
    case 'rift_fang':
      p.poly([[5, 2], [10, 2], [12, 6], [8, 15], [6, 7]], { light: '#fff6e0', base: '#e8d8b0', dark: '#8a7050' });
      p.set(8, 13, PAL.amber);
      break;
    case 'rift_quill':
      p.line(2, 14, 13, 2, '#e8d8b0', 2).set(13, 2, PAL.amber).set(14, 1, '#ffffff');
      p.line(3, 11, 5, 13, '#6a5030', 1);
      break;
    case 'rift_sinew':
      p.line(2, 4, 14, 12, '#ff8a8a', 2).line(2, 8, 14, 6, '#c05050', 2);
      p.ellipse(8, 8, 2, 2, '#ffd0d0');
      break;
    case 'rift_gland':
      p.ellipse(8, 9, 6, 5, { light: '#ffd08a', base: PAL.amber, dark: PAL.amberDim, hi: '#ffffff' });
      p.rect(7, 2, 2, 3, '#7a3a24');
      break;
    case 'glass_shard':
      p.poly([[3, 13], [6, 2], [9, 6], [7, 14]], { light: '#ffffff', base: '#9fd8e8', dark: '#4a7a98' });
      p.poly([[9, 13], [12, 5], [14, 10]], { light: '#e8fbff', base: '#9fd8e8', dark: '#4a7a98' });
      break;
    case 'prism_fragment':
      p.poly([[8, 1], [13, 8], [8, 15], [4, 8]], { light: '#d8ffff', base: PAL.cyan, dark: PAL.cyanDim, hi: '#ffffff' });
      p.line(8, 2, 8, 14, '#ffffff', 1);
      break;
    case 'mirror_fin':
      p.poly([[2, 14], [4, 2], [14, 6], [6, 14]], { light: '#ffffff', base: '#c8d8f0', dark: '#6a7aa0' });
      p.line(5, 4, 7, 12, PAL.violet, 1);
      break;
    case 'veil_silk':
      p.poly([[3, 2], [13, 2], [14, 10], [10, 14], [7, 11], [2, 14]], { light: '#e8e0ff', base: '#a090d8', dark: '#5a4a90' });
      break;
    case 'wraith_prism':
      p.poly([[8, 0], [15, 8], [8, 16], [1, 8]], { light: '#ffd6f6', base: PAL.magenta, dark: PAL.magentaDim, hi: '#ffffff' });
      p.poly([[8, 3], [12, 8], [8, 13], [4, 8]], { light: '#d8ffff', base: PAL.cyan, dark: PAL.cyanDim });
      break;
    // Ashcrawler (Ch3.3), placeholder icons.
    case 'ash_scale':
      p.poly([[3, 4], [10, 2], [14, 7], [11, 14], [4, 12]], { light: '#a8a2a8', base: '#6a666e', dark: '#34323a' });
      p.line(5, 6, 11, 11, PAL.amber, 1);
      break;
    case 'cinder_gland':
      p.ellipse(8, 9, 6, 5.5, { light: '#fff2c0', base: PAL.amber, dark: '#8a3a10', hi: '#ffffff' });
      p.rect(7, 1, 2, 4, '#3e3a46');
      break;
    case 'vent_chimney':
      p.rect(5, 2, 6, 12, '#3e3a46').rect(5, 2, 6, 1, '#9a94a0').rect(6, 3, 4, 1, PAL.amber);
      p.ellipse(8, 1, 3, 1.5, '#6a666e');
      break;
    case 'slag_club':
      p.ellipse(8, 9, 6, 5.5, { light: '#d08850', base: '#7a4a30', dark: '#3a2010' });
      p.set(6, 7, PAL.amber).set(10, 11, PAL.amber).rect(7, 1, 2, 4, '#3e3a46');
      break;
    case 'ember_heart':
      p.ellipse(8, 9, 6.5, 6, { light: '#fff2c0', base: '#ff7a3a', dark: '#6a1a10', hi: '#ffffff' });
      p.ellipse(8, 9, 2.5, 2.5, '#fff2c0').rect(6, 1, 2, 3, '#3e3a46');
      break;
    case 'living_cinder_sac':
      p.rect(4, 3, 8, 11, '#1c1a22').rect(5, 6, 6, 7, PAL.amber).set(7, 9, '#fff2c0');
      p.rect(3, 1, 10, 2, '#9fd8e8');
      break;
    // Ironmaw (Ch3.2), placeholder icons.
    case 'iron_hide':
      p.poly([[2, 4], [9, 2], [14, 5], [13, 13], [3, 14]], { light: '#8a7068', base: '#5a443e', dark: '#2e201c' });
      p.line(4, 7, 12, 9, '#a8b0bc', 1).set(6, 11, '#d08850').set(10, 5, '#d08850');
      break;
    case 'mandible_shard':
      p.poly([[2, 13], [11, 2], [14, 4], [6, 14]], { light: '#e0e6f0', base: '#a8b0bc', dark: '#343a46' });
      p.set(12, 3, '#ffffff');
      break;
    case 'ram_plate':
      p.poly([[2, 13], [4, 4], [10, 2], [14, 6], [13, 13]], { light: '#d08850', base: '#9a5428', dark: '#4a2410' });
      p.poly([[5, 11], [6, 6], [10, 5], [11, 11]], '#6a7280');
      break;
    case 'greave_bolt':
      p.rect(6, 2, 4, 12, '#6a7280').rect(4, 2, 8, 3, '#a8b0bc').rect(6, 13, 4, 1, '#343a46');
      for (const y of [7, 9, 11]) p.line(6, y, 9, y, '#343a46', 1);
      break;
    case 'siege_shell':
      p.ellipse(8, 9, 7, 5.5, { light: '#a8b0bc', base: '#6a7280', dark: '#343a46', hi: '#e0e6f0' });
      p.line(5, 4, 5, 14, '#343a46', 1).line(11, 4, 11, 14, '#343a46', 1).set(8, 7, '#d08850');
      break;
    case 'furnace_core':
      p.ellipse(8, 8, 6.5, 6.5, { light: '#fff2c0', base: PAL.amber, dark: '#6a2a10', hi: '#ffffff' });
      p.ellipse(8, 8, 2.5, 2.5, '#fff2c0');
      break;
    case 'living_iron_marrow':
      p.rect(4, 3, 8, 11, '#2e201c').rect(5, 6, 6, 7, '#6a7280').set(7, 9, PAL.amber).set(9, 7, '#e0e6f0');
      p.rect(3, 1, 10, 2, '#9fd8e8');
      break;
    case 'gear-body-iron':
      p.poly([[2, 3], [6, 2], [10, 2], [14, 3], [13, 14], [3, 14]], { light: '#a8b0bc', base: '#6a7280', dark: '#343a46' });
      p.rect(2, 3, 3, 4, '#9a5428').rect(11, 3, 3, 4, '#9a5428').rect(7, 5, 2, 7, PAL.amber);
      break;
    // Guttermaw (Ch2.4), placeholder icons.
    case 'maw_hide':
      p.poly([[2, 4], [9, 2], [14, 5], [13, 13], [3, 14]], { light: '#a08a7a', base: '#6a5448', dark: '#3a2a24' });
      p.line(4, 8, 12, 7, '#3a2a24', 1).line(5, 11, 11, 11, '#3a2a24', 1);
      break;
    case 'grinder_tooth':
      p.poly([[3, 4], [13, 4], [12, 12], [9, 14], [7, 12], [4, 14]], { light: '#fff6e0', base: '#e8dcc0', dark: '#8a7a60' });
      p.line(5, 6, 11, 6, '#8a7a60', 1);
      break;
    case 'bellow_membrane':
      p.ellipse(8, 8, 6.5, 5, { light: '#f0c8b8', base: '#c08878', dark: '#6a4038' });
      for (const r of [2, 4]) p.ellipse(8, 8, r, r * 0.7, '#6a4038');
      break;
    case 'digging_claw':
      p.poly([[3, 2], [10, 3], [14, 12], [8, 14]], { light: '#fff6e0', base: '#e8dcc0', dark: '#8a7a60' });
      p.rect(2, 1, 4, 3, '#6a5448');
      break;
    case 'sump_plate':
      p.poly([[2, 13], [3, 4], [8, 2], [13, 4], [14, 13]], { light: '#8a9a7a', base: '#56664a', dark: '#2a3424' });
      p.line(8, 3, 8, 13, '#2a3424', 1);
      break;
    case 'maw_heart':
      p.ellipse(8, 9, 6.5, 6, { light: '#f0a0a0', base: '#c04848', dark: '#5a1a1a', hi: '#ffffff' });
      p.rect(6, 1, 2, 3, '#6a5448').rect(9, 2, 2, 2, '#6a5448').set(6, 7, '#ffffff');
      break;
    case 'living_maw_gland':
      p.rect(4, 3, 8, 11, '#3a2a24').rect(5, 6, 6, 7, '#c08878').set(7, 9, PAL.amber);
      p.rect(3, 1, 10, 2, '#9fd8e8');
      break;
    case 'gear-body-maw':
      p.poly([[2, 3], [6, 2], [10, 2], [14, 3], [13, 14], [3, 14]], { light: '#8a9a7a', base: '#56664a', dark: '#2a3424' });
      p.rect(7, 4, 2, 9, PAL.amber);
      for (const x of [3, 5, 11, 13]) p.set(x, 2, '#c0d0a8');
      break;
    // Sporemother (Ch2.3), placeholder icons.
    case 'spore_cap':
      p.ellipse(8, 7, 6.5, 4, { light: '#e8c8a0', base: '#b88a60', dark: '#6a4a30' });
      p.rect(7, 10, 2, 5, '#c8a8d8').set(5, 6, '#fff0d8');
      break;
    case 'veil_spore':
      for (const [x, y] of [[5, 5], [10, 4], [8, 9], [4, 11], [12, 11]]) p.ellipse(x, y, 2, 2, { light: '#efe0ff', base: PAL.violet, dark: '#4a3460' });
      break;
    case 'brood_pod':
      p.ellipse(8, 9, 5, 6, { light: '#efe0ff', base: '#b090d0', dark: '#6a4a90' });
      p.set(8, 9, PAL.violet).rect(7, 1, 2, 3, '#4a3460');
      break;
    case 'tendril_fiber':
      p.line(3, 2, 7, 14, '#8a6aa0', 2).line(8, 2, 11, 14, '#c8a8d8', 2).line(12, 3, 13, 13, '#8a6aa0', 1);
      break;
    case 'mycelial_heart':
      p.ellipse(8, 8, 6, 6, { light: '#ffd6f6', base: '#e060c0', dark: '#8a2a70', hi: '#ffffff' });
      for (const [x, y] of [[2, 3], [14, 4], [3, 13], [13, 13]]) p.line(8, 8, x, y, '#efe0ff', 1);
      p.set(7, 6, '#ffffff');
      break;
    case 'living_spore_colony':
      p.ellipse(8, 10, 6.5, 4, '#2a1c38');
      p.ellipse(8, 9, 5, 2.5, { light: '#efe0ff', base: '#b090d0', dark: '#6a4a90' });
      p.rect(3, 3, 10, 2, '#9fd8e8').set(6, 7, PAL.violet).set(10, 6, PAL.violet);
      break;
    case 'gear-head-spore':
      p.ellipse(8, 8, 6, 6, { light: '#c8a8d8', base: '#8a6aa0', dark: '#4a3460' });
      p.rect(3, 7, 10, 3, PAL.violet);
      p.ellipse(8, 2, 5, 2, { light: '#e8c8a0', base: '#b88a60', dark: '#6a4a30' });
      break;
    // Mirebelcher (Ch2.2), placeholder icons.
    case 'mire_hide':
      p.poly([[2, 5], [8, 2], [14, 5], [13, 13], [3, 13]], { light: '#8aa04a', base: '#56682a', dark: '#2a3414' });
      for (const [x, y] of [[5, 6], [10, 8], [7, 11]]) p.set(x, y, '#2a3414');
      break;
    case 'acid_sac':
      p.ellipse(8, 9, 5.5, 5.5, { light: '#eaffb0', base: '#9dff5c', dark: '#4a9a2a' });
      p.rect(7, 1, 2, 4, '#56682a').set(6, 7, '#ffffff');
      break;
    case 'bile_gland':
      p.ellipse(8, 8, 6, 4.5, { light: '#e8d890', base: '#b8a050', dark: '#6a5a28' });
      p.line(4, 8, 12, 8, '#6a5a28', 1).set(12, 12, '#9dff5c');
      break;
    case 'rust_shell':
      p.poly([[2, 13], [3, 5], [8, 2], [13, 5], [14, 13]], { light: '#d08040', base: '#9a4c22', dark: '#4a220e' });
      p.line(6, 5, 6, 13, '#4a220e', 1).line(10, 4, 10, 13, '#4a220e', 1);
      break;
    case 'mire_pearl':
      p.ellipse(8, 8, 5.5, 5.5, { light: '#eaffb0', base: '#7ad04a', dark: '#2a5a1a', hi: '#ffffff' });
      p.set(6, 6, '#ffffff').set(7, 6, '#ffffff');
      break;
    case 'living_bile_culture':
      p.rect(4, 3, 8, 11, '#2a3414').rect(5, 6, 6, 7, '#9dff5c').rect(6, 7, 1, 3, '#eaffb0');
      p.rect(3, 1, 10, 2, '#9fd8e8');
      break;
    // Voltshrike (M12.2), placeholder icons.
    case 'storm_plume':
      p.line(3, 14, 12, 2, '#a8c8e8', 1);
      p.poly([[5, 11], [10, 3], [13, 4], [8, 12]], { light: '#a8c8e8', base: '#4a70a8', dark: '#22345a' });
      p.set(11, 5, PAL.cyan).set(8, 9, PAL.cyan);
      break;
    case 'coil_filament':
      for (let y = 3; y < 14; y += 3) p.ellipse(8, y, 5, 1.5, { light: '#f0b070', base: '#c07038', dark: '#6a3818' });
      p.set(13, 3, PAL.cyan);
      break;
    case 'arc_talon':
      p.poly([[4, 2], [9, 4], [13, 10], [11, 14], [8, 8]], { light: '#fff6e0', base: '#e8e0c8', dark: '#6a5a48' });
      p.set(11, 13, PAL.cyan).set(12, 12, '#ffffff');
      break;
    case 'capacitor_cell':
      p.rect(4, 3, 8, 11, '#2a3654').rect(4, 3, 8, 1, '#5a6a88').rect(6, 1, 4, 2, '#c07038');
      p.rect(6, 6, 4, 6, PAL.cyan).rect(7, 7, 1, 3, '#ffffff');
      break;
    case 'storm_heart':
      p.ellipse(8, 8, 6.5, 6.5, { light: '#5a6a88', base: '#2a3654', dark: '#141a2c' });
      p.ellipse(8, 8, 4, 4, { light: '#e8fbff', base: PAL.cyan, dark: PAL.cyanDim, hi: '#ffffff' });
      p.line(2, 4, 6, 8, '#ffffff', 1).line(10, 8, 14, 12, '#ffffff', 1);
      break;
    case 'living_capacitor':
      p.ellipse(8, 9, 6.5, 5.5, { light: '#5a6a88', base: '#2a3654', dark: '#141a2c' });
      p.ellipse(8, 9, 3.5, 2.5, PAL.cyan);
      p.rect(3, 1, 10, 2, '#9fd8e8').rect(3, 14, 10, 1, '#9fd8e8');
      break;
    case 'gear-body-shrike':
      p.poly([[2, 3], [6, 2], [10, 2], [14, 3], [13, 14], [3, 14]], { light: '#6a86a8', base: '#3a4e70', dark: '#1c2640' });
      p.rect(7, 4, 2, 9, PAL.cyan);
      for (const x of [3, 5, 11, 13]) p.set(x, 2, '#a8c8e8');
      break;
    case 'scrap_alloy':
      p.poly([[2, 10], [7, 4], [14, 6], [12, 13], [4, 14]], { light: '#c8ccd8', base: '#7a8090', dark: '#3a3e4a' });
      p.set(6, 9, '#2a2a34').set(10, 8, '#2a2a34');
      break;
    case 'copper_coil':
      for (let i = 0; i < 4; i++) p.ellipse(8, 4 + i * 3, 5, 2, i % 2 ? '#c8642a' : '#f0a060');
      p.rect(7, 1, 2, 14, '#5a3a2a');
      break;
    case 'glowmoss':
      p.ellipse(8, 10, 6, 4, { light: '#d0ffb0', base: PAL.lime, dark: PAL.limeDim });
      for (const [x, y] of [[5, 5], [9, 4], [12, 6]]) p.rect(x, y, 1, 4, PAL.lime);
      break;
    case 'coolant_gel':
      p.rect(6, 1, 4, 2, '#a9c6cc');
      p.poly([[4, 3], [12, 3], [13, 14], [3, 14]], { light: '#bff8ff', base: '#2aa8c0', dark: '#145a78' });
      p.rect(5, 6, 6, 1, '#e8fbff');
      break;
    case 'shock_trap':
      p.ellipse(8, 11, 7, 3, { light: '#9aa0b8', base: '#4a5068', dark: '#22263a' });
      p.rect(4, 6, 8, 4, '#2c3260').rect(5, 7, 6, 2, PAL.cyan);
      for (const x of [3, 7, 12]) p.set(x, 4, PAL.cyan).set(x + 1, 3, '#e8fbff');
      break;
    case 'gravity_snare':
      p.ellipse(8, 11, 7, 3, { light: '#b8a8d8', base: '#5a4a88', dark: '#2a2048' });
      p.ellipse(8, 7, 4, 4, { light: '#e8d8ff', base: '#b06aff', dark: '#5a2a98' });
      p.rect(7, 6, 2, 2, '#ffffff');
      break;
    case 'preserved_neural_tissue':
      p.rect(5, 1, 6, 2, '#a9c6cc');
      p.poly([[3, 3], [13, 3], [13, 14], [3, 14]], { light: '#d8f8ff', base: '#6aa8b8', dark: '#2a5a68' });
      p.ellipse(8, 9, 3, 3, PAL.magenta).set(7, 8, '#ffd0f0');
      break;
    case 'intact_optical_membrane':
      p.ellipse(8, 8, 6, 5, { light: '#e8fbff', base: '#8fd3d8', dark: '#3f6a7a' });
      p.ellipse(8, 8, 2, 2, PAL.violet).set(9, 7, '#ffffff');
      break;
    case 'preserved_rift_marrow':
      p.rect(5, 1, 6, 2, '#a9c6cc');
      p.poly([[3, 3], [13, 3], [13, 14], [3, 14]], { light: '#ffd8c0', base: '#c06a3a', dark: '#5a2a14' });
      p.rect(6, 6, 4, 6, '#e8d8b0');
      break;
    case 'living_veil_strand':
      for (let i = 0; i < 5; i++) p.rect(3 + i * 2, 2 + (i % 2) * 2, 1, 11, i % 2 ? '#e8fbff' : '#9fd8e8');
      p.set(8, 3, PAL.violet).set(6, 10, PAL.violet);
      break;
    // Variant materials (M11.3), placeholder icons.
    case 'alpha_rift_mane':
      for (let i = 0; i < 6; i++) p.rect(2 + i * 2, 3 + (i % 3), 1, 10 - (i % 3), i % 2 ? '#ffd8a0' : '#c06a3a');
      p.rect(2, 12, 12, 2, '#5a2a14');
      break;
    case 'alpha_rift_heart':
      p.ellipse(8, 9, 5, 5, { light: '#ffb0a0', base: '#c03a3a', dark: '#5a1414' });
      p.rect(7, 2, 2, 3, '#e8d8b0').set(8, 8, '#ffe0d0');
      p.set(3, 4, PAL.amber).set(13, 4, PAL.amber);
      break;
    case 'bloom_crystal':
      p.poly([[8, 1], [12, 6], [10, 14], [6, 14], [4, 6]], { light: '#ffe0f4', base: '#ff6ac8', dark: '#8a2a6a' });
      p.rect(7, 4, 1, 6, '#ffffff');
      break;
    case 'mutated_heart_prism':
      p.poly([[8, 1], [14, 8], [8, 15], [2, 8]], { light: '#ffe8ff', base: '#d86ae8', dark: '#5a2a78' });
      p.ellipse(8, 8, 2, 2, PAL.magenta).set(7, 7, '#ffffff');
      break;
    case 'alpha_scythe_edge':
      p.poly([[2, 13], [13, 2], [14, 4], [4, 14]], { light: '#fff4d0', base: '#d8c070', dark: '#6a5a24' });
      p.rect(2, 13, 2, 2, '#3a3a50');
      break;
    case 'alpha_neural_core':
      p.ellipse(8, 8, 6, 6, { light: '#fff0c0', base: '#e8a83a', dark: '#6a4a14' });
      p.ellipse(8, 8, 2, 2, PAL.cyan).set(7, 7, '#ffffff');
      break;
    case 'static_ganglion':
      p.ellipse(8, 9, 5, 4, { light: '#e8d8ff', base: '#8a5cff', dark: '#3a2a78' });
      for (const [x, y] of [[2, 3], [13, 4], [3, 14], [14, 13]]) p.set(x, y, PAL.cyan);
      p.rect(7, 2, 1, 4, PAL.cyan);
      break;
    case 'mutated_neural_core':
      p.ellipse(8, 8, 6, 6, { light: '#f0d8ff', base: '#b06aff', dark: '#3a1a68' });
      p.ellipse(8, 8, 2, 2, PAL.magenta).set(7, 7, '#ffffff');
      p.rect(1, 8, 3, 1, PAL.cyan).rect(12, 8, 3, 1, PAL.cyan);
      break;
    case 'medgel':
      p.rect(6, 1, 4, 3, '#a9c6cc');
      p.poly([[4, 4], [12, 4], [13, 14], [3, 14]], { light: '#eaffd0', base: '#5cff9d', dark: '#2a8a5a' });
      p.rect(7, 7, 2, 5, '#ffffff').rect(5, 9, 6, 1, '#ffffff');
      break;
    case 'gear-head-prism':
      p.ellipse(8, 8, 6, 6, { light: '#e8fbff', base: '#9fd8e8', dark: '#4a7a98' });
      p.rect(3, 7, 10, 3, '#ffffff').rect(5, 8, 6, 1, PAL.violet);
      break;
    case 'gear-body-riftfang':
      p.poly([[2, 3], [6, 2], [10, 2], [14, 3], [13, 14], [3, 14]], { light: '#c06a3a', base: '#7a3a24', dark: '#3a1a14' });
      p.rect(7, 4, 2, 9, PAL.amber);
      for (const x of [4, 6, 10, 12]) p.set(x, 3, '#e8d8b0');
      break;
    case 'gear-head-cyan':
    case 'gear-head-stalker': {
      const st = id.endsWith('stalker');
      p.ellipse(8, 8, 6, 6, st ? { light: '#8a5aaa', base: '#55306e', dark: '#2a1638' } : { light: '#7a83aa', base: '#4a5074', dark: '#262a44' });
      p.rect(3, 7, 10, 3, st ? PAL.magenta : PAL.cyan);
      if (st) p.poly([[4, 4], [2, 0], [6, 3]], '#8a5aaa').poly([[12, 4], [14, 0], [10, 3]], '#8a5aaa');
      break;
    }
    case 'gear-body-jacket':
    case 'gear-body-chitin': {
      const ch = id.endsWith('chitin');
      p.poly([[2, 3], [6, 2], [10, 2], [14, 3], [13, 14], [3, 14]], ch ? { light: '#8fd3d8', base: '#3f6a7a', dark: '#1b2b3a' } : { light: '#4a5590', base: '#2c3260', dark: '#1a1c3a' });
      p.rect(7, 4, 2, 9, ch ? PAL.lime : PAL.cyan);
      break;
    }
    case 'gear-head-rift':
      p.ellipse(8, 9, 6, 6, { light: '#c06a3a', base: '#7a3a24', dark: '#3a1a14' });
      p.poly([[4, 6], [2, 0], [7, 4]], '#e8d8b0').poly([[12, 6], [14, 0], [9, 4]], '#e8d8b0');
      p.rect(3, 8, 10, 3, PAL.amber);
      break;
    case 'gear-body-glass':
      p.poly([[2, 3], [6, 2], [10, 2], [14, 3], [13, 14], [3, 14]], { light: '#c8f0ff', base: '#7ab0c8', dark: '#3a5a78' });
      p.rect(7, 4, 2, 9, PAL.violet).rect(3, 3, 3, 2, '#e8fbff').rect(10, 3, 3, 2, '#e8fbff');
      break;
    case 'aug-optic':
    case 'aug-motor':
    case 'aug-neural':
    case 'aug-bio': {
      // M8.5 augments: an implant chip with a category glyph.
      const col = { optic: PAL.cyan, motor: PAL.amber, neural: PAL.magenta, bio: PAL.lime }[id.slice(4) as 'optic'];
      p.rect(3, 3, 10, 10, '#3a3f66').rect(3, 3, 10, 1, '#6a7098').rect(3, 12, 10, 1, '#1a1c3a');
      for (const k of [5, 8, 11]) p.set(k - 1, 1, PAL.steel).set(k - 1, 2, PAL.steel).set(k - 1, 13, PAL.steel).set(k - 1, 14, PAL.steel);
      if (id === 'aug-optic') p.ellipse(8, 8, 3, 2, col).set(8, 8, '#ffffff');
      else if (id === 'aug-motor') p.rect(5, 9, 6, 2, col).rect(9, 6, 2, 3, col);
      else if (id === 'aug-neural') p.rect(5, 7, 6, 1, col).rect(7, 5, 1, 6, col).rect(9, 6, 1, 4, col);
      else p.ellipse(8, 8, 2.5, 3, col);
      break;
    }
    default: {
      // M8.4 arms / waist / legs pieces: one shape per slot, coloured by set.
      const m = /^gear-(arms|waist|legs)-(\w+)$/.exec(id);
      if (!m) { p.rect(4, 4, 8, 8, PAL.steel); break; }
      const set = SET_ICON[m[2]] ?? SET_ICON.guild;
      if (m[1] === 'arms') {
        // A pair of gloves with forearm guards.
        for (const x of [2, 9]) {
          p.rect(x, 2, 5, 7, set.main).rect(x, 9, 5, 5, set.dark);
          p.rect(x, 6, 5, 2, set.accent);
        }
      } else if (m[1] === 'waist') {
        p.rect(1, 5, 14, 3, set.main).rect(7, 5, 2, 3, set.accent);
        p.rect(2, 8, 4, 5, set.dark).rect(10, 8, 4, 5, set.dark);
      } else {
        // Two boots seen from the front, knee plates on top.
        for (const x of [3, 9]) {
          p.rect(x, 2, 4, 10, set.main).rect(x - 1, 12, 5, 3, set.dark);
          p.rect(x, 4, 4, 2, set.accent);
        }
      }
    }
  }
  return p.outline(PAL.outline);
}

const SET_ICON: Record<string, { main: string; dark: string; accent: string }> = {
  guild: { main: '#2c3260', dark: '#0e0f1e', accent: PAL.cyan },
  hex: { main: '#3f6a7a', dark: '#16242e', accent: '#8fd3d8' },
  rift: { main: '#7a3a24', dark: '#3a1a14', accent: '#e8d8b0' },
  glass: { main: '#7ab0c8', dark: '#3a5a78', accent: '#e8fbff' },
  mire: { main: '#56682a', dark: '#4a220e', accent: '#d08040' },
  ash: { main: '#3e3a46', dark: '#1c1a22', accent: PAL.amber },
};

export const ICON_IDS = [
  'hex_chitin', 'razor_talon', 'scythe_shard', 'optical_membrane', 'phase_lens', 'pristine_scythe', 'neural_core',
  'optical_fragment', 'reinforced_chitin', 'phase_membrane',
  'rift_hide', 'rift_fang', 'rift_quill', 'rift_sinew', 'rift_gland',
  'glass_shard', 'prism_fragment', 'mirror_fin', 'veil_silk', 'wraith_prism',
  'gear-head-prism', 'gear-body-riftfang',
  'gear-head-rift', 'gear-body-glass', 'aug-optic', 'aug-motor', 'aug-neural', 'aug-bio',
  ...['guild', 'hex', 'rift', 'glass'].flatMap((set) => ['arms', 'waist', 'legs'].map((slot) => `gear-${slot}-${set}`)),
  'scrap_alloy', 'copper_coil', 'glowmoss', 'coolant_gel',
  'shock_trap', 'gravity_snare', 'preserved_neural_tissue', 'intact_optical_membrane', 'preserved_rift_marrow', 'living_veil_strand',
  'alpha_rift_mane', 'alpha_rift_heart', 'bloom_crystal', 'mutated_heart_prism',
  'alpha_scythe_edge', 'alpha_neural_core', 'static_ganglion', 'mutated_neural_core',
  'storm_plume', 'coil_filament', 'arc_talon', 'capacitor_cell', 'storm_heart', 'living_capacitor', 'gear-body-shrike',
  'mire_hide', 'acid_sac', 'bile_gland', 'rust_shell', 'mire_pearl', 'living_bile_culture', 'gear-legs-mire',
  'spore_cap', 'veil_spore', 'brood_pod', 'tendril_fiber', 'mycelial_heart', 'living_spore_colony', 'gear-head-spore',
  'maw_hide', 'grinder_tooth', 'bellow_membrane', 'digging_claw', 'sump_plate', 'maw_heart', 'living_maw_gland', 'gear-body-maw',
  'ash_scale', 'cinder_gland', 'vent_chimney', 'slag_club', 'ember_heart', 'living_cinder_sac', 'gear-arms-ash',
  'iron_hide', 'mandible_shard', 'ram_plate', 'greave_bolt', 'siege_shell', 'furnace_core', 'living_iron_marrow', 'gear-body-iron',
  'medgel', 'gear-head-cyan', 'gear-head-stalker', 'gear-body-jacket', 'gear-body-chitin',
];
