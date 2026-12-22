const { service, send, handler, readBody } = require("./_core");
module.exports = handler(async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  /* Signature is over the RAW body — never re-serialise parsed JSON. */
  const raw = typeof req.body === "string" ? req.body : await readBody(req);
  send(res, 200, await service().handleWebhook(req.headers, raw));
});
module.exports.config = { api: { bodyParser: false } };
