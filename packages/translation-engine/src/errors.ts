export class ProviderError extends Error {
  constructor(
    public readonly providerId: string,
    message: string,
    public readonly kind: "quota" | "network" | "auth" | "unsupported" | "bad-response" | "disabled" = "network",
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export class AllProvidersFailedError extends Error {
  constructor(public readonly errors: ProviderError[]) {
    super(
      errors.length
        ? "Không dịch được: " + errors.map((e) => `${e.providerId}: ${e.message}`).join("; ")
        : "Chưa bật dịch vụ dịch nào. Vào Cài đặt để bật ít nhất một dịch vụ.",
    );
    this.name = "AllProvidersFailedError";
  }
}
