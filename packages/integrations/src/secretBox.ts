import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { ConfigurationError } from "@mediatic/shared";

export interface EncryptedSecret {
  ciphertext: string;
  iv: string;
  authTag: string;
}

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;

/**
 * Provider tokens are encrypted at rest with AES-256-GCM. The key comes from
 * the deployment secret store (ENCRYPTION_KEY), never from the database.
 */
export class SecretBox {
  private readonly key: Buffer;

  constructor(base64Key: string) {
    if (!base64Key) {
      throw new ConfigurationError("ENCRYPTION_KEY is required to encrypt provider tokens");
    }
    const key = Buffer.from(base64Key, "base64");
    if (key.length !== 32) {
      throw new ConfigurationError("ENCRYPTION_KEY must be 32 bytes base64 encoded");
    }
    this.key = key;
  }

  encrypt(plaintext: string): EncryptedSecret {
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    return {
      ciphertext: ciphertext.toString("base64"),
      iv: iv.toString("base64"),
      authTag: cipher.getAuthTag().toString("base64"),
    };
  }

  decrypt(secret: EncryptedSecret): string {
    const decipher = createDecipheriv(ALGORITHM, this.key, Buffer.from(secret.iv, "base64"));
    decipher.setAuthTag(Buffer.from(secret.authTag, "base64"));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(secret.ciphertext, "base64")),
      decipher.final(),
    ]);
    return plaintext.toString("utf8");
  }
}
