export class RollResult {
  constructor(
    public Rolls: number[],
    public Modifier: number,
    public DieSize: number,
    public Explosions: number[] = []
  ) {}
  get Maximum(): number {
    return this.DieSize * this.Rolls.length + this.Modifier;
  }
  get Total(): number {
    return [...this.Rolls, ...this.Explosions].reduce((p, c) => c + p, 0) + this.Modifier;
  }

  /**
   * {@returns} empty string when the modifier is 0, " +X" or "-Y" otherwise (with a leading space)
   */
  get ModifierText(): string {
    if (this.Modifier === 0) {
      return ""
    }
    const absModifier = Math.abs(this.Modifier);
    return ` ${this.Modifier > 0 ? "+" : "-"} ${absModifier}`;
  }

  get ResultString(): string {
    const explosions = this.Explosions.length ? ` explosions [${this.Explosions}]` : "";
    return `[${this.Rolls}]${explosions}${this.ModifierText} = ${this.Total}`
  }
}
