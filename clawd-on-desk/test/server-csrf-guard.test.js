"use strict";

// Security regression: the local hook server (127.0.0.1:23333-23337) must
// reject cross-origin browser POSTs to /state and /permission. Legit hook
// clients (hooks/server-config.js) send Content-Type: application/json and
// no Origin header; a web page attacking 127.0.0.1 always sends an Origin
// and, to skip the CORS preflight, a text/plain body. See SECURITY-FINDINGS.md.

const { describe, it } = require("node:test");
const assert = require("node:assert");

const { isForbiddenCrossOriginRequest } = require("../src/server").__test;

describe("isForbiddenCrossOriginRequest", () => {
  it("allows a local hook POST (json, no Origin)", () => {
    const req = { headers: { "content-type": "application/json" } };
    assert.equal(isForbiddenCrossOriginRequest(req), false);
  });

  it("allows json with charset parameter", () => {
    const req = { headers: { "content-type": "application/json; charset=utf-8" } };
    assert.equal(isForbiddenCrossOriginRequest(req), false);
  });

  it("rejects any request carrying an Origin header", () => {
    const req = {
      headers: { "content-type": "application/json", origin: "https://evil.example" },
    };
    assert.equal(isForbiddenCrossOriginRequest(req), true);
  });

  it("rejects a null-origin (file://) browser request", () => {
    const req = { headers: { "content-type": "application/json", origin: "null" } };
    assert.equal(isForbiddenCrossOriginRequest(req), true);
  });

  it("rejects the text/plain CORS-safelisted bypass body", () => {
    const req = { headers: { "content-type": "text/plain" } };
    assert.equal(isForbiddenCrossOriginRequest(req), true);
  });

  it("rejects a POST with no content-type", () => {
    const req = { headers: {} };
    assert.equal(isForbiddenCrossOriginRequest(req), true);
  });
});
