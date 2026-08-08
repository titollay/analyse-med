import mysql.connector
import sys

drugs = sys.argv[1:] if len(sys.argv) > 1 else ["VENTOLINE"]

conn = mysql.connector.connect(host="localhost", user="root", password="", database="loinic")
cursor = conn.cursor()

for drug in drugs:
    cursor.execute("DELETE FROM drug_details WHERE brand_name = %s", (drug,))
    print(f"✅ Deleted cached record for: {drug} (rows affected: {cursor.rowcount})")

conn.commit()
cursor.close()
conn.close()
print("Done. The next API request will re-fetch and re-merge the drug details.")
