declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    BANBIYORI_PUSH?: string;
    OPENAI_API_KEY?: string;
  }
}
