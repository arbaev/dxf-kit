/** Reads the bit-packed values of the DWG format (ODA specification, chapter 2). */
export class BitReader {
  private bit = 0;
  private readonly scratch = new DataView(new ArrayBuffer(8));

  constructor(private readonly bytes: Uint8Array) {}

  private bits(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i++, this.bit++) {
      const index = this.bit >> 3;
      if (index >= this.bytes.length) throw new RangeError("Unexpected end of bit data");
      value = (value << 1) | ((this.bytes[index] >> (7 - (this.bit & 7))) & 1);
    }
    return value;
  }

  /** Overwrite bytes [from, to) of the scratch buffer with the next bytes of the stream */
  private fill(from: number, to: number): void {
    for (let i = from; i < to; i++) this.scratch.setUint8(i, this.bits(8));
  }

  /** RL */
  rawLong(): number {
    this.fill(0, 4);
    return this.scratch.getInt32(0, true);
  }

  /** RD */
  rawDouble(): number {
    this.fill(0, 8);
    return this.scratch.getFloat64(0, true);
  }

  /** BS */
  bitShort(): number {
    switch (this.bits(2)) {
      case 0:
        this.fill(0, 2);
        return this.scratch.getInt16(0, true);
      case 1:
        return this.bits(8);
      case 2:
        return 0;
      default:
        return 256;
    }
  }

  /** BL */
  bitLong(): number {
    switch (this.bits(2)) {
      case 0:
        return this.rawLong();
      case 1:
        return this.bits(8);
      default:
        return 0;
    }
  }

  /** BD */
  bitDouble(): number {
    switch (this.bits(2)) {
      case 0:
        return this.rawDouble();
      case 1:
        return 1;
      default:
        return 0;
    }
  }

  /** DD: a double stored as its difference from a known value */
  bitDoubleWithDefault(value: number): number {
    const mode = this.bits(2);
    if (mode === 0) return value;
    if (mode === 3) return this.rawDouble();
    this.scratch.setFloat64(0, value, true);
    if (mode === 2) this.fill(4, 6);
    this.fill(0, 4);
    return this.scratch.getFloat64(0, true);
  }
}
