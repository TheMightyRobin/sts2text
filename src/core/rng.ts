/**
 * Bit-exact TypeScript port of Slay the Spire 2's RNG stack:
 *   - MegaRandom: xoshiro256** seeded through splitmix64 (MegaCrit.Sts2.Core.Random.MegaRandom)
 *   - Rng: the game-facing wrapper with a draw counter (MegaCrit.Sts2.Core.Random.Rng)
 *
 * Source of truth: sts2-sim `Random/MegaRandom.cs` and `Random/Rng.cs`.
 * Every method mirrors the C# arithmetic (64-bit BigInt state, float32 rounding where C# uses float).
 */

import { getDeterministicHashCode } from './hash';

const MASK64 = 0xffffffffffffffffn;
const INC_DOUBLE = 1.1102230246251565e-16; // 2^-53
const INC_FLOAT = Math.fround(5.9604645e-8); // 2^-24

function rotl64(x: bigint, r: number): bigint {
  const n = BigInt(r);
  return ((x << n) | (x >> (64n - n))) & MASK64;
}

/** Splitmix64 step. Returns [value, nextState]. */
export function splitmix64(x: bigint): [bigint, bigint] {
  const state = (x + 0x9e3779b97f4a7c15n) & MASK64;
  let z = state;
  z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
  z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & MASK64;
  return [z ^ (z >> 31n), state];
}

/** C# Math.Round(double): banker's rounding (round half to even). */
export function roundHalfToEven(v: number): number {
  const f = Math.floor(v);
  const diff = v - f;
  if (diff > 0.5) return f + 1;
  if (diff < 0.5) return f;
  return f % 2 === 0 ? f : f + 1;
}

export class MegaRandom {
  private s0 = 0n;
  private s1 = 0n;
  private s2 = 0n;
  private s3 = 0n;

  constructor(seed: bigint = 0n) {
    this.reinitialise(seed);
  }

  static fromState(s0: bigint, s1: bigint, s2: bigint, s3: bigint): MegaRandom {
    const r = new MegaRandom(0n);
    r.s0 = s0 & MASK64;
    r.s1 = s1 & MASK64;
    r.s2 = s2 & MASK64;
    r.s3 = s3 & MASK64;
    return r;
  }

  getState(): [bigint, bigint, bigint, bigint] {
    return [this.s0, this.s1, this.s2, this.s3];
  }

  reinitialise(seed: bigint): void {
    let x = seed & MASK64;
    [this.s0, x] = splitmix64(x);
    [this.s1, x] = splitmix64(x);
    [this.s2, x] = splitmix64(x);
    [this.s3, x] = splitmix64(x);
  }

  clone(): MegaRandom {
    return MegaRandom.fromState(this.s0, this.s1, this.s2, this.s3);
  }

  private nextULongInner(): bigint {
    const s = this.s0;
    let s2 = this.s1;
    let s3 = this.s2;
    let s4 = this.s3;
    const result = (rotl64((s2 * 5n) & MASK64, 7) * 9n) & MASK64;
    const t = (s2 << 17n) & MASK64;
    s3 ^= s;
    s4 ^= s2;
    s2 ^= s3;
    const sNew = s ^ s4;
    s3 ^= t;
    s4 = rotl64(s4, 45);
    this.s0 = sNew & MASK64;
    this.s1 = s2 & MASK64;
    this.s2 = s3 & MASK64;
    this.s3 = s4 & MASK64;
    return result;
  }

  nextULong(): bigint {
    return this.nextULongInner();
  }

  nextDouble(): number {
    return Number(this.nextULongInner() >> 11n) * INC_DOUBLE;
  }

  /** MegaRandom.Next(int maxValue) */
  nextIntBounded(maxValue: number): number {
    if (maxValue < 1) throw new RangeError(`maxValue must be > 0 (got ${maxValue})`);
    return Math.trunc(this.nextDouble() * maxValue);
  }

  /** MegaRandom.Next(int minValue, int maxValue) */
  nextIntRange(minValue: number, maxValue: number): number {
    if (minValue >= maxValue) throw new RangeError(`maxValue must be > minValue (got ${minValue}..${maxValue})`);
    return minValue + Math.trunc(this.nextDouble() * (maxValue - minValue));
  }

  nextBool(): boolean {
    return (this.nextULongInner() & 0x8000000000000000n) !== 0n;
  }

  nextFloat(): number {
    return Math.fround(Math.fround(Number(this.nextULongInner() >> 40n)) * INC_FLOAT);
  }
}

export class Rng {
  random: MegaRandom;
  counter = 0;

  constructor(seed: bigint | number = 0n, name?: string) {
    const base = typeof seed === 'bigint' ? seed : BigInt(seed);
    if (name !== undefined) {
      this.random = new MegaRandom((base + getDeterministicHashCode(name)) & MASK64);
    } else {
      this.random = new MegaRandom(base & MASK64);
    }
  }

  cloneExact(): Rng {
    const r = new Rng(0n);
    r.random = this.random.clone();
    r.counter = this.counter;
    return r;
  }

  nextBool(): boolean {
    this.counter++;
    return this.random.nextBool();
  }

  /** NextInt(maxExclusive). NOTE: default maxExclusive mirrors C# int.MaxValue. */
  nextInt(maxExclusive: number = 0x7fffffff): number {
    this.counter++;
    return this.random.nextIntBounded(maxExclusive);
  }

  nextIntRange(minInclusive: number, maxExclusive: number): number {
    if (minInclusive >= maxExclusive) throw new RangeError('Minimum must be lower than maximum.');
    this.counter++;
    return this.random.nextIntRange(minInclusive, maxExclusive);
  }

  nextUnsignedInt(minInclusive: number, maxExclusive: number): number {
    if (minInclusive >= maxExclusive) throw new RangeError('Minimum must be lower than maximum.');
    this.counter++;
    const num = this.random.nextDouble();
    const num2 = maxExclusive - minInclusive;
    return minInclusive + Math.trunc(num * num2);
  }

  nextUnsignedLong(): bigint;
  nextUnsignedLong(maxExclusive: bigint): bigint;
  nextUnsignedLong(minInclusive: bigint, maxExclusive: bigint): bigint;
  nextUnsignedLong(a?: bigint, b?: bigint): bigint {
    if (a === undefined) {
      this.counter++;
      return this.random.nextULong();
    }
    if (b === undefined) {
      if (a === MASK64) {
        this.counter++;
        return this.random.nextULong();
      }
      return this.nextUnsignedLong(0n, a);
    }
    if (a >= b) throw new RangeError('Minimum must be lower than maximum.');
    this.counter++;
    const num = this.random.nextDouble();
    const num2 = Number(b - a);
    return a + BigInt(Math.trunc(num * num2));
  }

  nextFloat(min = 0, max = 1): number {
    if (min > max) throw new RangeError('Minimum must not be higher than maximum.');
    this.counter++;
    // float result = (float)(NextDouble() * (max - min) + min)
    return Math.fround(this.random.nextDouble() * Math.fround(max - min) + min);
    void min;
  }

  nextDouble(): number;
  nextDouble(min: number, max: number): number;
  nextDouble(min?: number, max?: number): number {
    if (min === undefined) {
      this.counter++;
      return this.random.nextDouble();
    }
    const hi = max!;
    if (min > hi) throw new RangeError('Minimum must not be higher than maximum.');
    this.counter++;
    return this.random.nextDouble() * (hi - min) + min;
  }

  nextGaussianDouble(mean = 0.0, stdDev = 1.0, min = 0.0, max = 1.0): number {
    if (min > max) throw new RangeError('Minimum must not be higher than maximum.');
    if (mean < 0.0 || mean > 1.0) throw new RangeError('Mean must be within [0, 1].');
    let v: number;
    do {
      const d = 1.0 - this.nextDouble();
      const n = 1.0 - this.nextDouble();
      const mag = Math.sqrt(-2.0 * Math.log(d));
      const z = mag * Math.cos(Math.PI * 2.0 * n);
      v = mean + z * stdDev;
    } while (v < 0.0 || v > 1.0);
    return v * (max - min) + min;
  }

  nextGaussianFloat(mean = 0.0, stdDev = 1.0, min = 0.0, max = 1.0): number {
    return Math.fround(this.nextGaussianDouble(mean, stdDev, min, max));
  }

  nextGaussianInt(mean: number, stdDev: number, min: number, max: number): number {
    if (min > max) throw new RangeError('Minimum must not be higher than maximum.');
    if (mean < min || mean > max) throw new RangeError('Mean must be within [min, max].');
    let v: number;
    do {
      const d = 1.0 - this.nextDouble();
      const n = 1.0 - this.nextDouble();
      const mag = Math.sqrt(-2.0 * Math.log(d)) * Math.sin(Math.PI * 2.0 * n);
      v = roundHalfToEven(mean + stdDev * mag);
    } while (v < min || v > max);
    return v;
  }

  nextItem<T>(items: readonly T[]): T | undefined {
    if (items.length === 0) return undefined;
    return items[this.nextIntRange(0, items.length)];
  }

  /** Removes and returns a random item from a mutable array. */
  takeItem<T>(items: T[]): T | undefined {
    if (items.length === 0) return undefined;
    const idx = this.nextIntRange(0, items.length);
    return items.splice(idx, 1)[0];
  }

  weightedNextItem<T>(items: readonly T[], weightFetcher: (item: T) => number): T {
    return Rng.weightedNextItem(this.nextFloat(), items, weightFetcher, items[items.length - 1]!);
  }

  /** static WeightedNextItem: float arithmetic like C# (`float num2 = randInput * num; num2 -= weight`). */
  static weightedNextItem<T>(
    randInput: number,
    items: readonly T[],
    weightFetcher: (item: T) => number,
    fallback: T,
  ): T {
    let sum = 0;
    for (const it of items) sum = Math.fround(sum + Math.fround(weightFetcher(it)));
    let num2 = Math.fround(Math.fround(randInput) * sum);
    for (const it of items) {
      num2 = Math.fround(num2 - Math.fround(weightFetcher(it)));
      if (num2 <= 0) return it;
    }
    return fallback;
  }

  toString(): string {
    return `Rng(counter=${this.counter})`;
  }
}
