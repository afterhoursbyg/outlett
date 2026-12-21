export class ApiProblem extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly destination?: string,
    public readonly headers?: Record<string, string>,
  ) {
    super(message);
  }
}
