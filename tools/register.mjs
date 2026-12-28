// สมัครร้านและเก็บ key ลง .env โดยไม่พิมพ์ secret key ออกหน้าจอ (ต้องใช้ Node 18+)
// ใช้: node register.mjs https://YOUR-API-DOMAIN "ชื่อร้าน" shop@example.com
import { appendFileSync, existsSync, readFileSync } from 'node:fs'

const [api, name, email] = process.argv.slice(2)
if (!api || !name || !email) {
  console.error('usage: node register.mjs <api> <name> <email>')
  process.exit(1)
}
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '')
if (read('.env').includes('SHOP_SECRET_KEY=')) {
  console.error('.env มี SHOP_SECRET_KEY อยู่แล้ว ไม่สมัครซ้ำ')
  process.exit(1)
}
// เตรียม .gitignore ก่อน จะได้ไม่มีช่วงที่ .env ถูก commit ได้
if (!/^\.env$/m.test(read('.gitignore'))) appendFileSync('.gitignore', '\n.env\n.env.tmp\n')

const res = await fetch(`${api}/merchants`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ name, email }),
})
const data = await res.json()
if (!res.ok) {
  console.error(res.status, data.message)
  process.exit(1)
}
appendFileSync(
  '.env',
  `SHOP_API=${api}\nSHOP_SECRET_KEY=${data.secret_key}\nSHOP_PUBLISHABLE_KEY=${data.publishable_key}\n`
)
console.log('สมัครแล้ว เก็บ key ใน .env')
console.log('merchant id:', data.merchant.id)
console.log('publishable key:', data.publishable_key)
