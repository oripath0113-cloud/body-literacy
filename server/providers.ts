import { createHash, createHmac, randomBytes } from 'node:crypto'
import { adCopy } from '../src/lib/delivery.ts'
import { formatPhone, normalizePhone, phoneOk } from '../src/lib/rules.ts'

export interface KakaoProfile {
  kakaoId: string
  name: string
  phone: string
  email: string
}

export function env(name: string) {
  return process.env[name]?.trim() || ''
}

export function payappReady() {
  return Boolean(env('PAYAPP_USERID') && env('PAYAPP_LINKKEY') && env('PAYAPP_LINKVAL') && env('PAYAPP_REQUEST_KEY') && env('PUBLIC_API_URL'))
}

export function messagesReady() {
  return Boolean(env('SOLAPI_API_KEY') && env('SOLAPI_API_SECRET') && env('SOLAPI_SENDER') && env('KAKAO_PF_ID'))
}

async function readJson(response: Response) {
  return (await response.json().catch(() => ({}))) as Record<string, unknown>
}

export async function kakaoProfile(accessToken: string): Promise<KakaoProfile> {
  const response = await fetch('https://kapi.kakao.com/v2/user/me', {
    headers: { authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(8000),
  })
  const data = await readJson(response)
  if (!response.ok) throw new Error('카카오 로그인 시간이 지났어요. 다시 시도해 주세요.')
  const account = (data.kakao_account ?? {}) as {
    email?: string
    phone_number?: string
    profile?: { nickname?: string }
  }
  const phone = normalizePhone(account.phone_number || '')
  if (!phoneOk(phone)) throw new Error('카카오에 등록된 휴대전화 번호를 확인하지 못했어요. 전화번호 제공에 동의해 주세요.')
  return {
    kakaoId: String(data.id || ''),
    name: account.profile?.nickname?.trim() || '',
    phone,
    email: account.email?.trim() || '',
  }
}

function payappStamp(date = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

async function payappCall(fields: Record<string, string>) {
  const response = await fetch('https://api.payapp.kr/oapi/v2', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
    signal: AbortSignal.timeout(15000),
  })
  const data = Object.fromEntries(new URLSearchParams(await response.text()))
  if (data.state !== '1') throw new Error(data.errorMessage || '페이앱 요청이 거절됐어요.')
  return data
}

function payappAuth(cmd: string) {
  const userid = env('PAYAPP_USERID')
  const requestdate = payappStamp()
  const hash = createHash('sha256').update(userid + requestdate + env('PAYAPP_REQUEST_KEY')).digest('hex')
  return { cmd, userid, requestdate, hash }
}

export async function requestPayapp(input: { orderId: string; productId: string; userId: string; orderName: string; amount: number; phone: string; email: string }) {
  if (input.amount < 1000) throw new Error('페이앱은 1,000원부터 결제할 수 있어요.')
  const api = env('PUBLIC_API_URL').replace(/\/$/, '')
  const data = await payappCall({
    ...payappAuth('payrequest'),
    goodname: input.orderName.slice(0, 100),
    price: String(input.amount),
    recvphone: input.phone,
    recvemail: input.email,
    smsuse: 'n',
    feedbackurl: `${api}/api/pay/payapp`,
    returnurl: `${api}/api/pay/return?orderId=${encodeURIComponent(input.orderId)}`,
    var1: input.orderId,
    var2: input.productId,
    buyerid: input.userId,
    checkretry: 'y',
    skip_cstpage: 'y',
    openpaytype: 'card',
  })
  if (!data.payurl) throw new Error('페이앱 결제 창 주소를 받지 못했어요.')
  return { payurl: data.payurl, mulNo: data.mul_no || '' }
}

export async function cancelPayapp(mulNo: string) {
  const fields = {
    ...payappAuth('paycancel'),
    linkkey: env('PAYAPP_LINKKEY'),
    mul_no: mulNo,
    cancelmemo: '운영자 환불',
    partcancel: '0',
  }
  try {
    await payappCall(fields)
  } catch {
    await payappCall({ ...fields, cmd: 'paycancelreq' })
  }
}

function solapiAuth() {
  const date = new Date().toISOString()
  const salt = randomBytes(16).toString('hex')
  const signature = createHmac('sha256', env('SOLAPI_API_SECRET')).update(date + salt).digest('hex')
  return `HMAC-SHA256 apiKey=${env('SOLAPI_API_KEY')}, date=${date}, salt=${salt}, signature=${signature}`
}

export async function sendSolapi(message: Record<string, unknown>) {
  const response = await fetch('https://api.solapi.com/messages/v4/send', {
    method: 'POST',
    headers: {
      authorization: solapiAuth(),
      'content-type': 'application/json',
    },
    body: JSON.stringify({ message }),
    signal: AbortSignal.timeout(10000),
  })
  const data = await readJson(response)
  if (!response.ok) {
    const reason = data.errorMessage || data.message
    throw new Error(typeof reason === 'string' ? reason : '발송에 실패했어요.')
  }
}

export function alimtalkVariables(vars: Record<string, string>) {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(vars)) out[`#{${key}}`] = value
  return out
}

export function advertisement(body: string) {
  const optOut = env('AD_OPT_OUT')
  if (!optOut) throw new Error('광고 수신거부 번호가 서버에 없어요. AD_OPT_OUT을 넣은 뒤 다시 보내 주세요.')
  const text = adCopy(body, optOut)
  if (!text) throw new Error('보낼 문구를 입력해 주세요.')
  if (!text.includes('수신거부')) throw new Error('광고 문구에 수신거부 안내가 필요해요.')
  return text
}

export function displayPhone(phone: string) {
  return formatPhone(phone)
}
