// Minimal stand-in for Phaser so the code-drawn texture generator runs in Node.
const chain: any = new Proxy(function () {}, { get: () => chain, apply: () => chain });
export default {
  Display: { Color: { HexStringToColor: (h: string) => ({ color: parseInt(h.replace('#', ''), 16) }) } },
  BlendModes: {},
  Math: chain,
};
