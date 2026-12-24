export class InvalidAsinError extends Error {
  constructor(message = "The ASIN is not valid.") {
    super(message);
    this.name = "InvalidAsinError";
  }
}

export class BookNotFoundError extends Error {
  constructor(asin: string) {
    super(`No edition was found for ASIN ${asin}.`);
    this.name = "BookNotFoundError";
  }
}

export class BookSourceError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "BookSourceError";
  }
}
