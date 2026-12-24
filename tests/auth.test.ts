import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { generateKeyPair, SignJWT } from "jose";
import { authenticate } from "../lib/crm/security";
test("JWT audience, issuer, algorithm, expiry and device binding", async () => {
  const pair = await generateKeyPair("RS256");
  const cert = randomUUID() + randomUUID(),
    issuer = "https://id.example.invalid";
  const now = Math.floor(Date.now() / 1000);
  const token = (exp = now + 120, nbf = now - 5) =>
    new SignJWT({ sid: randomUUID(), cnf: { "x5t#S256": cert } })
      .setSubject(randomUUID())
      .setIssuer(issuer)
      .setAudience("crm")
      .setIssuedAt(now)
      .setNotBefore(nbf)
      .setExpirationTime(exp)
      .setProtectedHeader({ alg: "RS256" })
      .sign(pair.privateKey);
  const access = await token(),
    key = async () => pair.publicKey;
  assert.ok(await authenticate(access, cert, issuer, "crm", key));
  for (const invalid of [
    await token(now - 1),
    await token(now + 900),
    await token(now + 200, now + 80),
    access + "x",
  ])
    await assert.rejects(authenticate(invalid, cert, issuer, "crm", key));
  await assert.rejects(authenticate(access, cert, issuer, "other", key));
  await assert.rejects(
    authenticate(access, cert, issuer + "/other", "crm", key),
  );
  await assert.rejects(authenticate(access, "other", issuer, "crm", key));
});
