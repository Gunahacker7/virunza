const { service, send, handler } = require("./_core");
module.exports = handler(async (req, res) => {
  if (req.method !== "GET") return send(res, 405, { error: "GET only" });
  send(res, 200, service().menuPayload());
});
