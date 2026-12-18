declare module 'cubejs' {
  class Cube {
    constructor(other?: Cube);
    static fromString(str: string): Cube;
    static random(): Cube;
    static initSolver(): void;
    static inverse(alg: string): string;
    move(alg: string): this;
    solve(maxDepth?: number): string;
    asString(): string;
    isSolved(): boolean;
    upright(): string;
    identity(): this;
    clone(): Cube;
  }
  export = Cube;
}
