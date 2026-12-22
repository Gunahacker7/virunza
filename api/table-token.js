const { service, send, handler, readJson } = require("./_core");
module.exports = handler(async (req, res) => {
  if (req.method !== "POST") return send(res, 405, { error: "POST only" });
  const body = await readJson(req);
  send(res, 200, service().tableToken(req.headers, body.table));
});
