#!/usr/bin/env python3
"""Build a per-client Menu QR Pay file with baked config.
Usage: python3 build-client.py client.json [output.html]
client.json keys: name, tamilName, tagline, upi, wa, gst, taxLabel,
currency, currencyCode, locale, paymentLink, menu (list, optional).
Baked file: locked=true, localStorage settings/menu ignored on customer phones.
"""
import json, re, sys, pathlib
here = pathlib.Path(__file__).parent
cfg = json.loads(pathlib.Path(sys.argv[1]).read_text())
out = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else here / "client-index.html"
baked = {"locked": True, "name": cfg.get("name","Restaurant"),
 "tamilName": cfg.get("tamilName",""), "tagline": cfg.get("tagline",""),
 "upi": cfg.get("upi",""), "wa": str(cfg.get("wa","")).replace(" ",""),
 "gst": cfg.get("gst",5), "taxLabel": cfg.get("taxLabel","GST"),
 "currency": cfg.get("currency","₹"), "currencyCode": cfg.get("currencyCode","INR"),
 "locale": cfg.get("locale","en-IN"), "paymentLink": cfg.get("paymentLink",""),
 "backend": bool(cfg.get("backend", False)), "backendUrl": cfg.get("backendUrl",""),
 "shopId": cfg.get("shopId","demo"),
 "menu": cfg.get("menu")}
assert baked["upi"] or baked["paymentLink"], "upi or paymentLink required"
assert isinstance(baked["menu"], list) and baked["menu"], "menu (non-empty list) required - demo items must never sell under a real UPI"
if baked["upi"]:
    assert re.fullmatch(r"[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}", baked["upi"]), "invalid UPI ID"
    assert baked["upi"] != "yourname@upi", "placeholder UPI not allowed for client"
if baked["paymentLink"]:
    assert baked["paymentLink"].startswith("https://") and "{amount}" in baked["paymentLink"], "paymentLink must be https with {amount}"
assert isinstance(baked["gst"], (int, float)) and 0 <= baked["gst"] <= 28, "gst must be 0-28"
wa_digits = re.sub(r"\D", "", baked["wa"])
assert not baked["wa"] or 10 <= len(wa_digits) <= 15, "wa must be 10-15 digits with country code"
baked["wa"] = wa_digits
html = (here/"index.html").read_text()
baked_js = json.dumps(baked, ensure_ascii=False, indent=2).replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")
new, n = re.subn(r"const SHOP_CONFIG = \{.*?\n\};",
                 lambda m: "const SHOP_CONFIG = " + baked_js + ";",
                 html, count=1, flags=re.S)
assert n == 1, "SHOP_CONFIG block not found"
out.write_text(new)
print(f"Built {out} ({len(new)} bytes) for {baked['name']} locked=true")
