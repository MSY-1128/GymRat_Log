package com.fitlog.common;

import java.math.BigDecimal;

/**
 * 서버 계산 기준. 모든 계산은 BigDecimal로 수행하며 반올림하지 않는다.
 * (÷100, ÷200은 십진수로 정확히 나누어 떨어지므로 정밀도 손실이 없다.)
 * 화면에서 kcal은 정수, 영양소는 소수 1자리로 반올림해 표시한다.
 */
public final class Calculator {

    public static final BigDecimal MALE_CONSTANT = BigDecimal.valueOf(5);
    public static final BigDecimal FEMALE_CONSTANT = BigDecimal.valueOf(-161);
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal TWO_HUNDRED = BigDecimal.valueOf(200);
    private static final BigDecimal OXYGEN_ML = new BigDecimal("3.5");

    private Calculator() {
    }

    /** Mifflin-St Jeor: 10×kg + 6.25×cm − 5×나이 + 상수(MALE=5, FEMALE=−161). 성별 미선택 시 null. */
    public static BigDecimal bmr(BigDecimal weightKg, BigDecimal heightCm, int age, SexForFormula sex) {
        if (sex == null || weightKg == null || heightCm == null) {
            return null;
        }
        BigDecimal constant = sex == SexForFormula.MALE ? MALE_CONSTANT : FEMALE_CONSTANT;
        return BigDecimal.TEN.multiply(weightKg)
                .add(new BigDecimal("6.25").multiply(heightCm))
                .subtract(BigDecimal.valueOf(5L * age))
                .add(constant);
    }

    /** 제지방량 = 체중 × (100 − 체지방률) / 100. */
    public static BigDecimal leanMass(BigDecimal weightKg, BigDecimal bodyFatPct) {
        if (weightKg == null || bodyFatPct == null) {
            return null;
        }
        return weightKg.multiply(HUNDRED.subtract(bodyFatPct)).divide(HUNDRED);
    }

    /** 체지방량 = 체중 × 체지방률 / 100. */
    public static BigDecimal fatMass(BigDecimal weightKg, BigDecimal bodyFatPct) {
        if (weightKg == null || bodyFatPct == null) {
            return null;
        }
        return weightKg.multiply(bodyFatPct).divide(HUNDRED);
    }

    /** Katch-McArdle: 370 + 21.6 × 제지방량kg. 성별·나이를 쓰지 않는다. */
    public static BigDecimal bmrFromLeanMass(BigDecimal leanMassKg) {
        if (leanMassKg == null) {
            return null;
        }
        return new BigDecimal("370").add(new BigDecimal("21.6").multiply(leanMassKg));
    }

    /** 단백질 목표 g = 제지방 1kg당 g × 제지방량. */
    public static BigDecimal proteinTarget(BigDecimal gramsPerKgLean, BigDecimal leanMassKg) {
        if (gramsPerKgLean == null || leanMassKg == null) {
            return null;
        }
        return gramsPerKgLean.multiply(leanMassKg);
    }

    /** TDEE = BMR × 활동계수. BMR이 null이면 null. */
    public static BigDecimal tdee(BigDecimal bmr, BigDecimal activityFactor) {
        if (bmr == null || activityFactor == null) {
            return null;
        }
        return bmr.multiply(activityFactor);
    }

    /** 100g 기준 값 × 섭취g / 100. */
    public static BigDecimal perGrams(BigDecimal per100g, BigDecimal grams) {
        return per100g.multiply(grams).divide(HUNDRED);
    }

    /**
     * 이전 헬스 기록(set_minutes 없음)의 1세트 시간. 새 기록은 횟수로 정한다({@link #setMinutes}).
     * 들어 올린 무게로 칼로리를 직접 구하는 검증된 식은 없어서, 세트 시간과 체감 강도별 MET로 계산한다.
     */
    public static final BigDecimal MINUTES_PER_SET = new BigDecimal("2.5");
    /** 1회 수행 시간(올리기 1초 + 내리기 2초 정도의 보통 템포) */
    public static final int SECONDS_PER_REP = 3;
    /** 세트 사이 휴식(근비대·근력 운동 권장 1~3분의 중간, ACSM 2009) */
    public static final int REST_SECONDS_PER_SET = 120;

    /** 헬스 1세트 시간(분) = (횟수 × 3초 + 휴식 120초) ÷ 60. 10회면 2.5분. 소수 둘째 자리. */
    public static BigDecimal setMinutes(int reps) {
        return BigDecimal.valueOf((long) reps * SECONDS_PER_REP + REST_SECONDS_PER_SET)
                .divide(BigDecimal.valueOf(60), 2, java.math.RoundingMode.HALF_UP);
    }

    /**
     * 헬스 체감 강도별 MET 배율. Compendium of Physical Activities의 웨이트 트레이닝 가볍게 3.5 · 보통 5.0 · 힘들게 6.0을
     * 보통 기준으로 나눈 값(0.7 · 1.0 · 1.2)을 종목 MET에 곱한다.
     */
    public static BigDecimal strengthMet(BigDecimal met, com.fitlog.exercise.Intensity intensity) {
        BigDecimal factor = switch (intensity) {
            case LIGHT -> new BigDecimal("0.7");
            case MODERATE -> BigDecimal.ONE;
            case VIGOROUS -> new BigDecimal("1.2");
        };
        return met.multiply(factor).setScale(2, java.math.RoundingMode.HALF_UP);
    }

    /** 운동 kcal = MET × 3.5 × 체중kg / 200 × 분. 휴식 대사를 포함한 총 소모 추정치. */
    public static BigDecimal exerciseKcal(BigDecimal met, BigDecimal weightKg, int minutes) {
        return exerciseKcal(met, weightKg, BigDecimal.valueOf(minutes));
    }

    public static BigDecimal exerciseKcal(BigDecimal met, BigDecimal weightKg, BigDecimal minutes) {
        return met.multiply(OXYGEN_ML).multiply(weightKg).divide(TWO_HUNDRED).multiply(minutes);
    }

    /** 헬스 추정 시간 = 세트 수 × 1세트 시간(없으면 이전 기록의 2.5분). */
    public static BigDecimal strengthMinutes(int sets, BigDecimal setMinutes) {
        return (setMinutes != null ? setMinutes : MINUTES_PER_SET).multiply(BigDecimal.valueOf(sets));
    }

    /** 거리 기반 kcal = 거리 계수(kcal/kg/km) × 체중kg × km. 달리기는 속도와 거의 무관하게 약 1kcal/kg/km. */
    public static BigDecimal distanceKcal(BigDecimal kcalPerKgKm, BigDecimal weightKg, BigDecimal km) {
        return kcalPerKgKm.multiply(weightKg).multiply(km);
    }

    /**
     * 속도(km/h)에 맞는 MET. 곡선은 "속도:MET" 점을 쉼표로 이은 문자열("6.4:6.0,8.0:8.3")이고,
     * 점 사이는 직선으로 잇고 양 끝 밖은 끝점 값을 쓴다. 소수 둘째 자리까지.
     */
    public static BigDecimal metForSpeed(String curve, BigDecimal speedKmh) {
        double v = speedKmh.doubleValue();
        double[][] pts = java.util.Arrays.stream(curve.split(","))
                .map(p -> p.trim().split(":"))
                .map(p -> new double[] {Double.parseDouble(p[0]), Double.parseDouble(p[1])})
                .toArray(double[][]::new);
        double met;
        if (v <= pts[0][0]) {
            met = pts[0][1];
        } else if (v >= pts[pts.length - 1][0]) {
            met = pts[pts.length - 1][1];
        } else {
            int i = 1;
            while (pts[i][0] < v) {
                i++;
            }
            double[] a = pts[i - 1];
            double[] b = pts[i];
            met = a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]);
        }
        return BigDecimal.valueOf(met).setScale(2, java.math.RoundingMode.HALF_UP);
    }

    /** 평균 속도(km/h) = 거리 ÷ (분 ÷ 60). 소수 둘째 자리까지. */
    public static BigDecimal speedKmh(BigDecimal km, int minutes) {
        return km.multiply(BigDecimal.valueOf(60)).divide(BigDecimal.valueOf(minutes), 2, java.math.RoundingMode.HALF_UP);
    }

    /** 거리 = 속도 × 분 ÷ 60. 소수 둘째 자리까지. */
    public static BigDecimal distanceKm(BigDecimal speedKmh, int minutes) {
        return speedKmh.multiply(BigDecimal.valueOf(minutes)).divide(BigDecimal.valueOf(60), 2, java.math.RoundingMode.HALF_UP);
    }

    /** 볼륨 = 세트 × 횟수 × 무게kg. */
    public static BigDecimal volume(int sets, int reps, BigDecimal liftedKg) {
        return liftedKg.multiply(BigDecimal.valueOf((long) sets * reps));
    }

    /** 남은 칼로리 = 목표 − 섭취. 목표가 없으면 null. 음수도 그대로 반환. */
    public static BigDecimal remaining(Integer targetKcal, BigDecimal consumedKcal) {
        if (targetKcal == null) {
            return null;
        }
        return BigDecimal.valueOf(targetKcal).subtract(consumedKcal);
    }
}
