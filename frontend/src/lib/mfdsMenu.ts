import type { ExternalFood } from '../api/types';

/** 같은 이름의 식약처 결과 묶음. rep = 대표(100g 열량의 중간값), others = 나머지. */
export interface MenuGroup {
  name: string;
  rep: ExternalFood;
  others: ExternalFood[];
}

/**
 * 같은 이름(공백 무시)끼리 묶고, 묶음마다 100g 열량이 가운데인 항목을 대표로 둔다.
 * 조사 기관·레시피에 따라 같은 메뉴도 값이 여러 개라(김치찌개 100g 19~61kcal) 가운데 값이 무난하다.
 * 대표도 실제 식약처 항목 하나이므로 가져오면 그 값이 그대로 쓰인다. 순서는 처음 나온 순서를 따른다.
 */
export function groupByName(items: ExternalFood[]): MenuGroup[] {
  const byKey = new Map<string, ExternalFood[]>();
  for (const f of items) {
    const key = f.name.replace(/\s+/g, '');
    const list = byKey.get(key);
    if (list) list.push(f);
    else byKey.set(key, [f]);
  }
  return [...byKey.values()].map((list) => {
    // 이미 가져온 항목이 있으면 그것을 대표로(내 기록과 같은 값)
    const imported = list.find((f) => f.importedFoodId != null);
    const sorted = [...list].sort((a, b) => a.kcal - b.kcal);
    const rep = imported ?? sorted[Math.floor((sorted.length - 1) / 2)] ?? list[0]!;
    return { name: rep.name, rep, others: list.filter((f) => f !== rep) };
  });
}

/**
 * 식당에서 흔히 나오는 1인분(대략값, g). 식약처 DB의 음식 분류(category) 기준.
 * 같은 DB에 있는 외식 메뉴의 1인분 중량(예: 김치찌개 400g, 짜장면 600g)을 참고해 둥글게 잡은 값이며 가게마다 다르다.
 * 밥류는 공기밥(약 210g)과 비빔밥·덮밥(400g 이상)이 섞여 있어 넣지 않는다.
 */
export const RESTAURANT_PORTION: Record<string, number> = {
  '찌개 및 전골류': 400,
  '국 및 탕류': 600,
  '면 및 만두류': 550,
  '죽 및 스프류': 400,
  '볶음류': 250,
  '구이류': 200,
  '튀김류': 200,
  '찜류': 300,
  '조림류': 150,
  '전·적 및 부침류': 150,
};

/** 원본 1인분이 이보다 작으면(식당 1인분의 70% 미만) 식당 1인분을 제안한다. */
const SMALL_RATIO = 0.7;

/**
 * 원본 1인분이 식당에서 나오는 양보다 많이 작게 잡힌 음식이면 식당 1인분(g)을, 아니면 null.
 * 브랜드·외식 메뉴(제조사가 정한 1회 제공량)와 분류를 모르는 음식은 제안하지 않는다.
 */
export function restaurantPortion(f: Pick<ExternalFood, 'category' | 'servingGrams' | 'restaurant' | 'dbClassName'>): number | null {
  if (f.restaurant || f.dbClassName === '상용제품' || !f.category) return null;
  const portion = RESTAURANT_PORTION[f.category];
  if (portion == null) return null;
  if (f.servingGrams != null && f.servingGrams >= portion * SMALL_RATIO) return null;
  return portion;
}
