/**
 * QR codes for Stellar addresses, made here so that no other service sees who is paid.
 *
 * One size is enough: version 4 with error correction M holds 90 characters of base32, and an address has 56 or 69.
 * A reader accepts any of the eight masks. This one always uses the first.
 */
const SIZE = 33;
const BLOCKS = 2;
const DATA_PER_BLOCK = 32;
const CHECK_PER_BLOCK = 18;
const CAPACITY = 90;
const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:";
/** Correction level M and mask 0, already with their check bits. */
const FORMAT = 0x5412;

/** `true` is a dark module. */
export function qrModules(text: string): boolean[][] {
  const dark = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false));
  const fixed = Array.from({ length: SIZE }, () => new Array<boolean>(SIZE).fill(false));
  const set = (x: number, y: number, value: boolean) => {
    if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
    dark[y]![x] = value;
    fixed[y]![x] = true;
  };
  const rings = (cx: number, cy: number, radius: number, light: number[]) => {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) set(cx + dx, cy + dy, !light.includes(Math.max(Math.abs(dx), Math.abs(dy))));
    }
  };

  for (let i = 0; i < SIZE; i++) {
    set(i, 6, i % 2 === 0);
    set(6, i, i % 2 === 0);
  }
  for (const [x, y] of [[3, 3], [SIZE - 4, 3], [3, SIZE - 4]] as const) rings(x, y, 4, [2, 4]);
  rings(SIZE - 7, SIZE - 7, 2, [1]);
  for (let i = 0; i < 15; i++) {
    const bit = ((FORMAT >> i) & 1) === 1;
    if (i < 6) set(8, i, bit);
    else if (i < 8) set(8, i + 1, bit);
    else if (i === 8) set(7, 8, bit);
    else set(14 - i, 8, bit);
    if (i < 8) set(SIZE - 1 - i, 8, bit);
    else set(8, SIZE - 15 + i, bit);
  }
  set(8, SIZE - 8, true);

  const bits = codewords(text).flatMap((byte) => toBits(byte, 8));
  let next = 0;
  let up = true;
  for (let right = SIZE - 1; right > 0; right -= 2) {
    if (right === 6) right--;
    for (let step = 0; step < SIZE; step++) {
      const y = up ? SIZE - 1 - step : step;
      for (const x of [right, right - 1]) {
        if (!fixed[y]![x]) dark[y]![x] = ((bits[next++] ?? 0) === 1) !== ((x + y) % 2 === 0);
      }
    }
    up = !up;
  }
  return dark;
}

/** The dark modules as one SVG path, a unit wide each. */
export function qrPath(text: string): { path: string; size: number } {
  const path = qrModules(text).flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join("");
  return { path, size: SIZE };
}

const toBits = (value: number, length: number) => Array.from({ length }, (_, i) => (value >> (length - 1 - i)) & 1);

function codewords(text: string): number[] {
  const values = [...text].map((character) => ALPHABET.indexOf(character));
  if (values.length > CAPACITY || values.includes(-1)) throw new Error(`No QR code of this size for "${text}"`);
  const bits = [...toBits(0b0010, 4), ...toBits(values.length, 9)];
  for (let i = 0; i < values.length; i += 2) {
    const [first, second] = [values[i]!, values[i + 1]];
    bits.push(...(second === undefined ? toBits(first, 6) : toBits(first * ALPHABET.length + second, 11)));
  }
  const length = BLOCKS * DATA_PER_BLOCK;
  bits.push(...toBits(0, Math.min(4, length * 8 - bits.length)));
  while (bits.length % 8 !== 0) bits.push(0);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(""), 2));
  for (let pad = 0xec; data.length < length; pad ^= 0xec ^ 0x11) data.push(pad);

  const blocks = Array.from({ length: BLOCKS }, (_, i) => data.slice(i * DATA_PER_BLOCK, (i + 1) * DATA_PER_BLOCK));
  const weave = (parts: number[][]) => parts[0]!.flatMap((_, i) => parts.map((part) => part[i]!));
  return [...weave(blocks), ...weave(blocks.map(checkBytes))];
}

/** Product in the field of 256 elements that QR codes use. */
function times(a: number, b: number): number {
  let product = 0;
  for (let i = 7; i >= 0; i--) {
    product = (product << 1) ^ ((product >> 7) * 0x11d);
    if ((b >> i) & 1) product ^= a;
  }
  return product;
}

/** Remainder of the block after division by (x - 1)(x - 2)(x - 4)…, one factor for each check byte. */
function checkBytes(block: number[]): number[] {
  let divisor = [1];
  for (let i = 0, root = 1; i < CHECK_PER_BLOCK; i++, root = times(root, 2)) {
    divisor = [...divisor, 0].map((value, at) => value ^ (at === 0 ? 0 : times(divisor[at - 1]!, root)));
  }
  const rest = [...block, ...new Array<number>(CHECK_PER_BLOCK).fill(0)];
  for (let i = 0; i < block.length; i++) {
    const lead = rest[i]!;
    divisor.forEach((value, at) => (rest[i + at] = rest[i + at]! ^ times(value, lead)));
  }
  return rest.slice(block.length);
}
