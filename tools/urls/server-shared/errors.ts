export class UrlsError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) =>
  new UrlsError(404, `${what} not found`);
export const conflict = (message: string) =>
  new UrlsError(409, message);
