// เปลี่ยน secret key ของร้านและเขียนลง .env โดยไม่พิมพ์ออกหน้าจอ (ต้องใช้ Node 18+)
// รันในโฟลเดอร์ที่มี .env: node rotate-key.mjs
import { readFileSync, renameSync, writeFileSync } from 'node:fs'

const text = readFileSync('.env', 'utf8')
const value = (name) => text.match(new RegExp(`^${name}=(.*?)\\r?$`, 'm'))?.[1]
const api = value('SHOP_API')
const key = value('SHOP_SECRET_KEY')
if (!api || !key) {
  console.error('.env ต้องมี SHOP_API และ SHOP_SECRET_KEY')
  process.exit(1)
}
const res = await fetch(`${api}/merchant/secret-key`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${key}` },
})
const data = await res.json()
if (!res.ok) {
  console.error(res.status, data.message)
  process.exit(1)
}
// เขียนไฟล์ใหม่แล้วค่อยแทน จะได้ไม่เหลือ .env ครึ่งไฟล์
writeFileSync('.env.tmp', text.replace(key, data.secret_key))
renameSync('.env.tmp', '.env')
console.log('เปลี่ยน secret key แล้ว key เก่าใช้ไม่ได้ สำรองไฟล์ .env ใหม่ด้วย')
