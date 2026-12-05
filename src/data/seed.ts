import type { BreathPhase, ChallengeDay, Content, DB, ProofTemplate, Settings } from '../types'

const BOX = 'https://www.youtube.com/watch?v=tEmt1Znux58'
const SIGH = 'https://www.youtube.com/watch?v=rBdhqBGqiMc'
const MED = 'https://www.youtube.com/watch?v=o-kMJBWk9E0'
const MORNING = 'https://www.youtube.com/watch?v=4C-gxOE0j7s'
const FLOW = 'https://www.youtube.com/watch?v=yqeirBfn2j4'
const STAMP = '2026-11-29T09:00'

function day(
  n: number,
  title: string,
  summary: string,
  moves: Array<[string, string, string, string]>,
): ChallengeDay {
  return {
    day: n,
    title,
    summary,
    templateId: 'tpl-check',
    movements: moves.map(([name, videoUrl, description, practice], index) => ({
      id: `d${n}m${index + 1}`,
      name,
      videoUrl,
      description,
      practice,
    })),
  }
}

export const proofTemplates: ProofTemplate[] = [
  { id: 'tpl-check', name: '확인 체크', proof: 'check', label: '이 동작을 직접 해봤어요.', hint: '영상을 본 뒤 혼자 해보고 체크하면 오늘이 끝나요.' },
  { id: 'tpl-note', name: '몸의 한 줄', proof: 'note', label: '오늘 몸의 느낌', hint: '숨, 무게, 아직 무거운 곳을 한 줄로 남겨요.' },
  { id: 'tpl-count', name: '반복 횟수', proof: 'count', label: '실제로 반복한 횟수', hint: '영상 없이 해본 횟수를 숫자로 남겨요.' },
  { id: 'tpl-photo', name: '사진 인증', proof: 'photo', label: '오늘의 인증 사진', hint: '자세나 공간이 보이게 한 장 올리면 오늘이 끝나요.' },
]

const proofCycle = proofTemplates.map((item) => item.id)
function assignProofs(days: ChallengeDay[]) {
  days.forEach((day, index) => {
    day.templateId = proofCycle[index % proofCycle.length]
  })
}

const breathPrograms: Record<string, { sets: number; phases: BreathPhase[] }> = {
  '박스 호흡': { sets: 6, phases: [{ kind: 'in', seconds: 4 }, { kind: 'hold', seconds: 4 }, { kind: 'out', seconds: 4 }] },
  '생리적 한숨': { sets: 3, phases: [{ kind: 'in', seconds: 7, beats: 2 }, { kind: 'hold', seconds: 2 }, { kind: 'out', seconds: 8 }] },
  '복식 호흡': { sets: 8, phases: [{ kind: 'in', seconds: 4 }, { kind: 'out', seconds: 4 }] },
  '짧은 박스': { sets: 6, phases: [{ kind: 'in', seconds: 3 }, { kind: 'out', seconds: 3 }] },
  '시선 내리기': { sets: 5, phases: [{ kind: 'in', seconds: 3 }, { kind: 'out', seconds: 5 }] },
  '1대2 호흡': { sets: 10, phases: [{ kind: 'in', seconds: 3 }, { kind: 'out', seconds: 6 }] },
  '어깨 리셋': { sets: 8, phases: [{ kind: 'in', seconds: 3 }, { kind: 'out', seconds: 4 }] },
  '내가 고른 박자': { sets: 10, phases: [{ kind: 'in', seconds: 4 }, { kind: 'hold', seconds: 4 }, { kind: 'out', seconds: 4 }] },
  '또렷한 들숨': { sets: 12, phases: [{ kind: 'in', seconds: 2 }, { kind: 'out', seconds: 3 }] },
  '옆구리 호흡': { sets: 8, phases: [{ kind: 'in', seconds: 4 }, { kind: 'out', seconds: 4 }] },
  '돌아오는 숫자': { sets: 22, phases: [{ kind: 'in', seconds: 4 }, { kind: 'out', seconds: 4 }] },
  '시작 전 여섯 번': { sets: 6, phases: [{ kind: 'in', seconds: 4 }, { kind: 'hold', seconds: 4 }, { kind: 'out', seconds: 4 }] },
  '발목 펌프': { sets: 10, phases: [{ kind: 'in', seconds: 2 }, { kind: 'out', seconds: 2 }] },
  '턱과 날숨': { sets: 8, phases: [{ kind: 'in', seconds: 3 }, { kind: 'out', seconds: 5 }] },
  '남길 동작': { sets: 1, phases: [{ kind: 'in', seconds: 4 }, { kind: 'hold', seconds: 4 }, { kind: 'out', seconds: 4 }] },
}

function assignBreath(days: ChallengeDay[]) {
  days.forEach((day) => {
    day.movements.forEach((movement) => {
      const program = breathPrograms[movement.name] ?? {
        sets: 3,
        phases: [
          { kind: 'in' as const, seconds: 4 },
          { kind: 'out' as const, seconds: 6 },
        ],
      }
      movement.breath = program.phases.map((phase) => ({ ...phase }))
      movement.breathSets = program.sets
    })
  })
}

const breathDays: ChallengeDay[] = [
  day(1, '네 박자로 숨 고르기', '공부 전에 들숨과 날숨의 길이를 같게 맞춥니다.', [
    [
      '박스 호흡',
      BOX,
      '코로 넷을 세며 들이쉬고, 넷을 머금은 뒤, 넷을 세며 내쉽니다. 어깨는 귀에서 멀리 두고 배는 부드럽게 부풀립니다.',
      '영상 없이 같은 박자를 여섯 번만 반복하세요. 잡생각이 오면 숫자를 세던 자리로 돌아오면 됩니다.',
    ],
  ]),
  day(2, '막힌 한숨을 비우기', '긴장한 날, 짧게 두 번 들이쉬고 길게 한 번 비웁니다.', [
    [
      '생리적 한숨',
      SIGH,
      '코로 짧게 두 번 들이쉰 다음 입으로 길게 내쉽니다. 시험 직전처럼 가슴이 조일 때 쓰는 호흡입니다.',
      '책을 덮고 세 번만 하세요. 세 번째 날숨에서 어깨가 내려가는지 확인해 보세요.',
    ],
  ]),
  day(3, '배로만 숨 쉬기', '가슴은 조용히 두고, 배의 움직임만 남깁니다.', [
    [
      '복식 호흡',
      MED,
      '한 손은 가슴, 한 손은 배에 올립니다. 배가 먼저 부풀고 가슴 쪽 손은 거의 움직이지 않게 넷을 세며 쉽니다.',
      '앉은 자리에서 여덟 번. 가슴 쪽 손이 먼저 움직이면 속도를 늦추고 다시 시작하세요.',
    ],
  ]),
  day(4, '문제 앞에서 리셋', '막혔을 때 쓰는 두 동작입니다. 호흡 다음 시선을 내립니다.', [
    [
      '짧은 박스',
      BOX,
      '평소보다 작게, 셋을 세며 들이쉬고 셋을 세며 내쉽니다. 머금기는 하지 않습니다.',
      '막힌 문제 번호를 손가락으로 짚은 뒤 여섯 번만 하고 다시 그 문장으로 돌아오세요.',
    ],
    [
      '시선 내리기',
      SIGH,
      '고개가 화면으로 쏠리면 숨이 얕아집니다. 날숨에 턱을 한 뼘만 당기고 눈은 멀리 벽의 한 점을 봅니다.',
      '날숨 다섯 번. 매번 턱이 앞으로 나가는지, 아니면 목 뒤로 공간을 만드는지 느껴 보세요.',
    ],
  ]),
  day(5, '날숨을 더 길게', '들숨보다 날숨을 길게 두면 조급함이 내려갑니다.', [
    [
      '1대2 호흡',
      MED,
      '셋에 들이쉬고 여섯에 내쉽니다. 입이 마르면 코로만 내쉬어도 됩니다.',
      '열 번. 여섯을 채우기 힘들면 둘에 들이쉬고 넷에 내쉬도록 줄이세요.',
    ],
  ]),
  day(6, '어깨를 귀에서 떼기', '숨과 함께 어깨의 높이를 확인합니다.', [
    [
      '어깨 리셋',
      MORNING,
      '들숨에 어깨를 귀까지 올렸다가 날숨에 등 뒤로 내려놓습니다. 힘주어 누르지 말고 놓습니다.',
      '여덟 번. 마지막에는 올린 채로 멈추지 말고, 내려놓은 자리를 세 호흡 동안 유지하세요.',
    ],
  ]),
  day(7, '일주일의 숨 점검', '지금까지의 호흡 중 몸이 가장 편했던 박자를 고릅니다.', [
    [
      '내가 고른 박자',
      BOX,
      '박스, 생리적 한숨, 1대2 중에서 이번 주에 가장 편했던 하나를 다시 봅니다.',
      '고른 박자로 2분만 하세요. 제출할 때 어떤 박자였는지 한 줄로 적으면 다음 주의 기준이 됩니다.',
    ],
  ]),
  day(8, '졸릴 때 깨우는 들숨', '나른할 때는 날숨을 줄이고 들숨을 또렷하게 합니다.', [
    [
      '또렷한 들숨',
      SIGH,
      '코로 짧고 분명하게 들이쉰 뒤, 코로 편하게 내쉽니다. 일부러 크게 한숨 쉬지 않습니다.',
      '열두 번. 어지러우면 바로 멈추고 평소 호흡으로 돌아오세요.',
    ],
  ]),
  day(9, '갈비뼈 옆을 열기', '팔꿈치를 벌려 옆구리가 숨을 받을 자리를 만듭니다.', [
    [
      '옆구리 호흡',
      MORNING,
      '양 손을 갈비뼈 옆에 얹고, 들숨에 갈비뼈가 손바닥을 옆으로 미는지 확인합니다.',
      '여덟 번. 배가 앞으로만 나오면 손을 조금 더 등 쪽으로 옮겨 보세요.',
    ],
  ]),
  day(10, '잡생각이 오면 숨으로', '생각이 새는 순간을 숨 하나로 되돌립니다.', [
    [
      '돌아오는 숫자',
      MED,
      '넷을 세다 생각이 끼어들면 그 생각을 쫓지 않고 하나부터 다시 셉니다. 실패가 아니라 연습입니다.',
      '3분. 다시 센 횟수를 세지 말고, 돌아오기만 하세요.',
    ],
  ]),
  day(11, '모의고사 전 호흡', '시작 종을 가정하고 자리를 준비합니다.', [
    [
      '시작 전 여섯 번',
      BOX,
      '펜을 내려놓고 발바닥이 바닥에 닿았는지 확인한 뒤 박스 호흡을 합니다.',
      '여섯 번만 하고 바로 첫 문제를 읽으세요. 더 하지 않는 것도 연습입니다.',
    ],
  ]),
  day(12, '앉은 자리 순환', '오래 앉은 다리에 숨을 실어 보냅니다.', [
    [
      '발목 펌프',
      FLOW,
      '발목을 몸 쪽으로 당겼다가 멀리 밉니다. 들숨에 당기고 날숨에 밉니다.',
      '열 번 후 발바닥으로 바닥을 천천히 누르며 세 호흡 쉽니다.',
    ],
  ]),
  day(13, '긴장한 턱 풀기', '이를 악물면 숨이 목에서 막힙니다.', [
    [
      '턱과 날숨',
      SIGH,
      '윗니와 아랫니 사이에 혀가 쉴 틈을 두고, 날숨마다 어금니의 힘을 뺍니다.',
      '여덟 번. 혀가 입천장에 붙어 있으면 이를 살짝 벌려 공간을 만드세요.',
    ],
  ]),
  day(14, '내 호흡으로 남기기', '14일 중 내일도 쓸 한 가지를 고릅니다.', [
    [
      '남길 동작',
      BOX,
      '가장 자주 쓰게 된 동작을 마지막으로 따라 합니다. 완벽할 필요는 없고, 혼자 재현되면 됩니다.',
      '영상 없이 한 번 더. 제출 메모에 내일 시험이나 공부 전에 쓸 동작 이름을 적으세요.',
    ],
  ]),
]

const heelDays: ChallengeDay[] = [
  day(1, '발목을 펌프처럼', '구두를 벗은 직후, 발목으로 혈액을 올립니다.', [
    [
      '발목 펌프',
      MORNING,
      '발목을 몸쪽으로 당겼다가 멀리 뻗습니다. 아프면 범위를 줄이고, 저릿하면 멈춥니다.',
      '양발 각각 열다섯 번. 종아리가 살짝 조여졌다 풀리는지만 확인하세요.',
    ],
  ]),
  day(2, '종아리를 심장 쪽으로', '장딴지를 짜듯 눌러 아래에서 위로 보냅니다.', [
    [
      '종아리 쓸어 올리기',
      FLOW,
      '발목 뒤에서 무릎 뒤까지 양손으로 천천히 쓸어 올립니다. 위에서 아래로 세게 누르지 않습니다.',
      '다리당 열 번. 피부만 문지르기보다 근육이 손바닥에 실리는 압력으로 하세요.',
    ],
  ]),
  day(3, '발가락 펼치기', '굽 때문에 접혔던 발가락에 너비를 돌려줍니다.', [
    [
      '발가락 벌리기',
      MORNING,
      '손가락으로 발가락 사이를 벌리고 5초 머뭅니다. 발바닥 앞쪽이 땅으로 넓어지면 됩니다.',
      '한 발당 다섯 번. 쥐가 나면 발바닥을 바닥에 붙이고 숨을 고르세요.',
    ],
  ]),
  day(4, '벽에 다리 올리기', '다리를 심장보다 높게 두어 붓기가 빠질 시간을 줍니다.', [
    [
      '다리 올리기',
      FLOW,
      '엉덩이를 벽에 가깝게 두고 다리를 벽에 올립니다. 허리가 뜨면 엉덩이를 조금 떼세요. 종아리 뒤가 당기면 무릎을 살짝 굽힙니다.',
      '1분에서 3분. 발이 저리면 바로 무릎을 굽혀 내려오세요.',
    ],
  ]),
  day(5, '발바닥의 가운데', '하루 종일 눌린 발바닥 가운데를 풀어 줍니다.', [
    [
      '발바닥 누르기',
      MORNING,
      '엄지손가락으로 발바닥 가운데를 작고 둥글게 누릅니다. 아픈 점을 참지 말고 압력이 3 정도인 곳에서 멈춥니다.',
      '발당 1분. 끝나면 발바닥 전체로 바닥을 천천히 누르며 세 번 쉽니다.',
    ],
  ]),
  day(6, '무릎 뒤를 비우기', '무릎 뒤가 잠기면 종아리의 흐름도 멈춥니다.', [
    [
      '무릎 뒤 공간',
      FLOW,
      '무릎을 아주 살짝 굽혀 오금에 주먹 하나 정도의 공간을 만듭니다. 그 상태로 발목을 펌프합니다.',
      '다리당 열 번. 무릎을 완전히 펴고 잠그지 않는 것이 이 날의 포인트입니다.',
    ],
  ]),
  day(7, '붓기 기록', '어느 시각에, 어디가 먼저 부었는지 적습니다.', [
    [
      '오늘의 점검',
      MED,
      '발목, 발등, 종아리 중 어디가 가장 묵직한지 만져 보고 호흡을 고릅니다.',
      '1분 호흡 후 제출 메모에 시각과 부위를 적으세요. 이 기록이 카테고리 데이터의 핵심입니다.',
    ],
  ]),
  day(8, '골반을 살짝 높이기', '누워서 골반을 높이면 다리의 무게가 빠져나갑니다.', [
    [
      '낮은 브리지',
      MORNING,
      '무릎을 세우고 발바닥을 붙인 뒤, 날숨에 골반을 주먹 하나 높이만 듭니다. 허리를 꺾지 않습니다.',
      '여덟 번. 종아리에 경련이 오면 발을 더 가깝게 당기거나 동작을 멈추세요.',
    ],
  ]),
  day(9, '자기 전 다리', '잠들기 전 다리를 비우는 짧은 순서입니다.', [
    [
      '펌프 후 올리기',
      FLOW,
      '발목 펌프를 열 번 한 뒤 다리를 벽이나 쿠션 위에 올립니다.',
      '펌프 열 번, 올리기 2분. 저리면 각도를 낮추세요.',
    ],
  ]),
  day(10, '신었던 날의 회복', '10일의 동작 중 내일도 쓸 하나를 남깁니다.', [
    [
      '남길 동작',
      MORNING,
      '가장 발이 가벼워졌던 동작을 다시 합니다. 하이힐을 신은 날 저녁의 기본값으로 두면 됩니다.',
      '영상 없이 한 번 더 한 뒤, 남길 동작 이름을 제출 메모에 적으세요.',
    ],
  ]),
]

const shoulderDays: ChallengeDay[] = [
  day(1, '귀와 어깨 사이', '붙어 있던 어깨를 제자리로 내립니다.', [
    [
      '어깨 내려놓기',
      MORNING,
      '들숨에 어깨를 올리고 날숨에 등 뒤 주머니 쪽으로 내려놓습니다.',
      '열 번. 마지막 세 번은 올린 높이를 절반만 쓰세요.',
    ],
  ]),
  day(2, '턱을 뒤로', '모니터 쪽으로 나간 턱을 목 뒤로 보냅니다.', [
    [
      '턱 당기기',
      FLOW,
      '시선은 정면, 턱을 뒤로 밀어 목 뒤에 긴 선을 만듭니다. 고개를 숙이지 않습니다.',
      '여덟 번, 각 5초. 목 앞이 조이면 범위를 줄이세요.',
    ],
  ]),
  day(3, '날개뼈를 모으기', '말린 어깨를 뒤쪽 공간으로 엽니다.', [
    [
      '날개뼈',
      MORNING,
      '팔꿈치를 굽혀 갈비뼈 옆에 두고, 날숨에 날개뼈를 등 가운데로 살짝 모읍니다.',
      '열 번. 어깨를 귀로 같이 올리면 무효입니다. 귀와의 거리를 유지하세요.',
    ],
  ]),
  day(4, '가슴 앞 열기', '책상으로 짧아진 가슴 앞을 엽니다.', [
    [
      '문틀 스트레칭',
      FLOW,
      '팔꿈치를 문틀 높이에 두고 몸만 한 뼘 앞으로 이동합니다. 찌릿하면 팔을 낮춥니다.',
      '양쪽 20초씩 두 번. 허리를 꺾어 앞으로 나가지 마세요.',
    ],
  ]),
  day(5, '목 옆 숨', '한쪽으로 기운 목에 길이를 줍니다.', [
    [
      '목 옆',
      MED,
      '오른쪽 귀에 왼쪽 어깨로 기울이며 반대 어깨는 내립니다. 숨은 편하게 둡니다.',
      '양쪽 20초씩 두 번. 팔저림이 있으면 각도를 줄이세요.',
    ],
  ]),
  day(6, '퇴근 후 3분', '의자를 돌리고 하루를 접는 순서입니다.', [
    [
      '어깨, 턱, 날개뼈',
      MORNING,
      '어깨 내리기, 턱 당기기, 날개뼈 모으기를 각각 다섯 번 이어서 합니다.',
      '한 세트만. 더 하고 싶어도 여기서 멈추고 물의 온도, 목의 느낌을 적으세요.',
    ],
  ]),
  day(7, '내 책상의 기본값', '내일 업무 전에 쓸 한 동작을 정합니다.', [
    [
      '남길 동작',
      FLOW,
      '이번 주에 목과 어깨가 가장 편해졌던 동작을 다시 합니다.',
      '영상 없이 재현해 보고, 업무 시작 전에 할지 끝난 뒤에 할지 메모하세요.',
    ],
  ]),
]

export const defaultSettings = {
  adminPassword: 'bodyliteracy',
  kakaoJsKey: '',
  simulatedToday: null,
  buttonLabel: '오늘 시작하기',
  dailyTemplate:
    '{name}님, {product} {day}일차가 도착했어요.\n놓친 날이 있으면 그 일차부터 이어서 열립니다.\n알림 시간 {time}',
  remindTemplate:
    '{name}님, {product} 시작일을 정해 주세요.\n{deadline}까지 고르지 않으면 시작 기간이 끝납니다.',
  doneTemplate: '{name}님, {product}를 모두 마쳤어요.\n지난 회차는 연습 바구니에서 다시 볼 수 있어요.',
} satisfies Settings

function assignKeywords(days: ChallengeDay[], words: string[]) {
  days.forEach((item, index) => {
    item.keyword = words[index] ?? item.movements[0]?.name.slice(0, 2) ?? `${item.day}`
  })
}

assignProofs(breathDays)
assignBreath(breathDays)
assignProofs(heelDays)
assignProofs(shoulderDays)
assignKeywords(breathDays, ['박스', '한숨', '복식', '시선', '날숨', '어깨', '박자', '들숨', '옆구리', '숫자', '시작', '펌프', '턱', '남김'])
assignKeywords(heelDays, ['펌프', '종아리', '발가락', '올리기', '발바닥', '무릎', '점검', '골반', '잠', '남김'])
assignKeywords(shoulderDays, ['어깨', '턱', '날개', '가슴', '목', '퇴근', '남김'])

export const defaultContent: Content = {
  categories: ['호흡', '순환', '자세', '수면'],
  coupons: [
    {
      id: 'c-breath10',
      code: 'BREATH10',
      type: 'percent',
      value: 10,
      expiresOn: '2027-12-31',
      maxUses: 0,
      usedCount: 0,
      active: true,
      productIds: ['p-breath'],
    },
    {
      id: 'c-heel5000',
      code: 'HEEL5000',
      type: 'amount',
      value: 5000,
      expiresOn: '2027-06-30',
      maxUses: 100,
      usedCount: 0,
      active: true,
      productIds: ['p-heel'],
    },
  ],
  templates: proofTemplates,
  products: [
    {
      id: 'p-breath',
      slug: 'breath-14',
      title: '집중이 필요한 날을 위한 14일 호흡',
      quote: '숨이 얕아지면, 문장도 시선도 끊겨요.',
      subtitle: '수험생과 오래 앉는 사람을 위한 하루 몇 분',
      description:
        '문제가 안 풀릴 때 숨부터 짧아지는 사람을 위한 챌린지입니다. 매일 하나의 호흡을 영상으로 끝까지 보고, 설명대로 혼자 따라 한 뒤 그날의 몸을 한 줄로 남깁니다.',
      category: '호흡',
      emoji: '🌬️',
      accent: '#E8F3FF',
      imageUrl: 'covers/breath.jpg',
      price: 33000,
      compareAt: 39000,
      status: 'published',
      tags: ['집중', '수험'],
      days: breathDays,
      updatedAt: STAMP,
    },
    {
      id: 'p-heel',
      slug: 'heel-10',
      title: '하이힐 신는 사람을 위한 10일 부기 관리',
      quote: '매일 붓다 보면, 그게 내 다리 모양이 돼요.',
      subtitle: '그날 부기는 빼고, 칼수족 덜 붓는 다리로 만들어요',
      description:
        '오래 서 있거나 굽을 신은 날, 발목과 종아리에 남은 무게를 빼는 10일입니다. 영상을 끝까지 본 뒤에만 다음 동작으로 넘어가고, 마친 날은 연습 바구니에 남습니다.',
      category: '순환',
      emoji: '👠',
      accent: '#FFF4DB',
      imageUrl: 'covers/heel.jpg',
      price: 36000,
      compareAt: 45000,
      status: 'published',
      tags: ['부기', '발목'],
      days: heelDays,
      updatedAt: STAMP,
    },
    {
      id: 'p-shoulder',
      slug: 'shoulder-7',
      title: '책상 앞에서 굳은 어깨 7일',
      quote: '매일 앉던 그 자세 그대로, 몸이 굳어 가요.',
      subtitle: '퇴근하고 굳은 목과 어깨를 제자리로 돌려놔요',
      description:
        '모니터를 오래 보는 사람의 목과 어깨를 위한 7일입니다. 지금은 준비 중이고, 열리면 동의한 분께 카카오톡으로 먼저 알려 드립니다.',
      category: '자세',
      emoji: '🪑',
      accent: '#E6FBF2',
      imageUrl: 'covers/shoulder.jpg',
      price: 27000,
      compareAt: 32000,
      status: 'coming_soon',
      tags: ['어깨', '목', '데스크'],
      days: shoulderDays,
      updatedAt: STAMP,
    },
  ],
  site: {
    banner: '아침 7시 반, 카톡으로 오늘 할 운동 하나가 와요',
    heroEyebrow: '아침 7시 반, 카톡으로 오늘 할 운동 하나가 와요',
    heroTitle: '작심삼일 하려고\n운동을 시작하는 사람은 없습니다.',
    heroLead: '',
    heroSubtitle:
      '다들 이번엔 진짜 해 보려고 시작합니다.\n그런데 대부분 안 해도 아무 일 없으니까 얼마 안 가 멈추곤 합니다.\n그래서 바디문해력은 매일 카톡으로 오늘 할 운동을 먼저 보냅니다.',
    contactEmail: '',
    kakaoChannel: '',
    business: {
      name: '',
      representative: '',
      registrationNo: '',
      mailOrderNo: '',
      address: '',
      phone: '',
      privacyOfficer: '',
    },
    faqs: [
      {
        q: '하루에 얼마나 걸리나요?',
        a: '영상 길이에 따라 다르고, 보통은 몇 분이면 끝납니다. 영상을 끝까지 봐야 다음 단계로 넘어갑니다.',
      },
      {
        q: '결제하면 언제 시작하나요?',
        a: '결제한 날을 포함해 7일 안에서 시작일을 고릅니다. 알림톡을 받을 시각도 그때 정할 수 있습니다.',
      },
      {
        q: '하루를 놓치면 어떻게 되나요?',
        a: '못 한 일차를 다음 알림에서 다시 보내 드립니다. 그다음 일차는 놓친 날을 마친 다음 날로 밀립니다. 처음부터 구매를 취소하지 않아도 이어서 할 수 있습니다.',
      },
      {
        q: '지난 날은 다시 볼 수 있나요?',
        a: '이미 마친 회차는 연습 바구니에서 언제든 다시 볼 수 있습니다. 아직 하지 않은 다음 일차는 열리지 않습니다.',
      },
      {
        q: '로그인을 매번 해야 하나요?',
        a: '이 브라우저에서는 한 번 로그인하면 유지됩니다. 알림톡의 버튼으로 들어와도 다시 로그인하지 않습니다. 다른 기기에서는 카카오 로그인이 한 번 더 필요합니다.',
      },
      {
        q: '환불은 어떻게 되나요?',
        a: '1일차를 시작하기 전이라면 운영 관리자에서 환불할 수 있습니다. 카드로 결제한 주문은 그때 카드 취소로 이어집니다. 결제 키가 없는 동안의 데모 결제는 카드 청구가 없습니다.',
      },
    ],
  },
}

export function createSeed(): DB {
  return {
    version: 1,
    users: [],
    orders: [],
    enrollments: [],
    submissions: [],
    leads: [],
    notifications: [],
    weekComments: [],
    sessionUserId: null,
    adminSession: false,
    settings: structuredClone(defaultSettings),
    content: structuredClone(defaultContent),
  }
}
