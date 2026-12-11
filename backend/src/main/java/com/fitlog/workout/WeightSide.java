package com.fitlog.workout;

/**
 * 헬스 무게를 어떻게 입력했는지. 좌우가 따로 움직이는 머신·덤벨은 한쪽 무게만 적을 수 있다.
 *
 * <ul>
 *   <li>BOTH: 입력한 무게가 전체(양쪽 합계) 무게. 이전 기록은 모두 이것으로 본다</li>
 *   <li>EACH: 한쪽당 무게, 양쪽을 동시에 수행. 전체 무게 = 한쪽 × 2</li>
 *   <li>ALTERNATE: 한쪽당 무게, 한쪽씩 번갈아 수행. 전체 무게 = 한쪽 × 2이고 한 세트에 횟수 × 2번 움직인다</li>
 * </ul>
 */
public enum WeightSide {
    BOTH,
    EACH,
    ALTERNATE;

    /** 입력 무게에 곱해 전체 무게를 구하는 수 */
    public int loadMultiplier() {
        return this == BOTH ? 1 : 2;
    }

    /** 한 세트 동안 실제로 움직이는 횟수(번갈아 하면 양쪽을 따로 하므로 두 배) */
    public int movementsPerSet(int reps) {
        return this == ALTERNATE ? reps * 2 : reps;
    }
}
