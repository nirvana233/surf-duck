interface Livery {
  down: number
  wing: number
  tuft: number
  frame: number
  edge: number
  glass: number
  scarf: number
  deck: number
  stripe: number
  decal: number
}

/** Swatches are authored in sRGB and shared by the sculpt and its decals. */
export const PAINTS: readonly Livery[] = [
  {
    // Classic
    down: 0xffd628,
    wing: 0xffcc1f,
    tuft: 0xffbf17,
    frame: 0x1657d8,
    edge: 0x142e96,
    glass: 0x11f4ff,
    scarf: 0xf71e30,
    deck: 0xf3202b,
    stripe: 0xfff9ed,
    decal: 0xffce1c,
  },
  {
    // Mint sorbet
    down: 0x9fffc5,
    wing: 0x49de99,
    tuft: 0x36da9b,
    frame: 0x157ba8,
    edge: 0x0a4576,
    glass: 0xffc967,
    scarf: 0xff634c,
    deck: 0x109573,
    stripe: 0xffde71,
    decal: 0xfff7de,
  },
  {
    // Peach
    down: 0xffa6c4,
    wing: 0xff88ab,
    tuft: 0xff689a,
    frame: 0xfa357e,
    edge: 0xae1a60,
    glass: 0xffcbf8,
    scarf: 0xffcf28,
    deck: 0xff4385,
    stripe: 0xffedfb,
    decal: 0xfedb2c,
  },
  {
    // Blueberry sky
    down: 0xa09aff,
    wing: 0x8c7cf3,
    tuft: 0x855def,
    frame: 0x4734bb,
    edge: 0x261265,
    glass: 0xfa8bff,
    scarf: 0x26f3ff,
    deck: 0x5026bd,
    stripe: 0x48ffff,
    decal: 0xffcf2d,
  },
  {
    // Panda
    down: 0xfffcf4,
    wing: 0x273349,
    tuft: 0x273349,
    frame: 0x14c588,
    edge: 0x087359,
    glass: 0x8bffff,
    scarf: 0xff3a3f,
    deck: 0x136e58,
    stripe: 0x8fff69,
    decal: 0xfffcef,
  },
  {
    // Royal gold
    down: 0x293250,
    wing: 0x232943,
    tuft: 0xffc722,
    frame: 0xffb51b,
    edge: 0xb7520f,
    glass: 0xff8442,
    scarf: 0xee1c56,
    deck: 0x202040,
    stripe: 0xffae12,
    decal: 0xfff2aa,
  },
]
