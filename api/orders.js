const { service, send, handler, readJson, rateLimit } = require("./_core");
module.exports = handler(async (req, res) => {
  const svc = service();
  const url = new URL(req.url, "http://x");
  if (req.method === "POST") {
    rateLimit(req);
    return send(res, 201, await svc.createOrder(await readJson(req)));
  }
  if (req.method === "GET" && url.searchParams.get("id")) {
    return send(res, 200, { order: await svc.getOrder(
      url.searchParams.get("id"), url.searchParams.get("token")) });
  }
  if (req.method === "GET") { /* kitchen list, key required */
    return send(res, 200, { orders: await svc.listOrders(req.headers) });
  }
  if (req.method === "PATCH") {
    const body = await readJson(req);
    if (body.action === "claim") {
      return send(res, 200, { order: await svc.claimPaid(body.id, body.token) });
    }
    return send(res, 200, { order: await svc.setStatus(req.headers, body.id, body.status) });
  }
  send(res, 405, { error: "method not allowed" });
});
