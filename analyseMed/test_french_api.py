import urllib.request, json, sys

def test_french_api(drug_name):
    encoded = urllib.parse.quote(drug_name)
    url = f"https://medicaments-api.giygas.dev/v1/medicaments?search={encoded}&limit=3"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode())
            print("=== French API Search Response ===")
            print(json.dumps(data, ensure_ascii=False, indent=2)[:3000])

            results = data.get("results") or (data if isinstance(data, list) else [])
            if not results:
                print("❌ No results")
                return

            match = next((r for r in results if r.get("nom","").lower() == drug_name.lower()), results[0])
            print(f"\n✅ Best match: {match.get('nom')} | codeCIS: {match.get('codeCIS') or match.get('cis')}")

            cis = match.get("codeCIS") or match.get("cis")
            if cis:
                detail_url = f"https://medicaments-api.giygas.dev/v1/medicaments/{cis}"
                req2 = urllib.request.Request(detail_url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req2, timeout=10) as resp2:
                    detail = json.loads(resp2.read().decode())
                    print("\n=== Detail Response (keys present) ===")
                    print("Keys:", list(detail.keys()))
                    for k, v in detail.items():
                        if v:
                            print(f"  {k}: {str(v)[:200]}")
    except Exception as e:
        print(f"Error: {e}")

import urllib.parse
test_french_api(sys.argv[1] if len(sys.argv) > 1 else "VENTOLINE")
