package com.fitlog.workout;

import com.fitlog.exercise.Intensity;
import java.math.BigDecimal;

/**
 * 검증을 마친 기록 방식별 값. 방식에 쓰지 않는 값은 null.
 *
 * @param basis 시간 운동의 강도 기준(이전 형식의 시간 기록은 null)
 * @param met   이 기록에 적용할 MET. null이면 운동의 기본(보통) MET
 * @param setMinutes 헬스 1세트 시간(분, 횟수로 정함). 헬스가 아니면 null
 * @param weightSide 헬스 무게 기준(합계·한쪽당·번갈아). 헬스가 아니면 null
 */
public record WorkoutDetail(WorkoutMode mode, Integer minutes, BigDecimal distanceKm, Integer sets, Integer reps,
                            BigDecimal liftedKg, IntensityBasis basis, Intensity intensity, BigDecimal speedKmh,
                            BigDecimal met, BigDecimal setMinutes, WeightSide weightSide) {

    /** 강도 기준 없는 시간 기록(seed·이전 형식). 기본 MET. */
    public static WorkoutDetail time(int minutes) {
        return new WorkoutDetail(WorkoutMode.TIME, minutes, null, null, null, null, null, null, null, null, null, null);
    }

    public static WorkoutDetail level(int minutes, Intensity intensity, BigDecimal met) {
        return new WorkoutDetail(WorkoutMode.TIME, minutes, null, null, null, null, IntensityBasis.LEVEL, intensity,
                null, met, null, null);
    }

    /** 거리 또는 속도로 강도를 정한 시간 기록. 거리·속도는 둘 다 채워 둔다. */
    public static WorkoutDetail paced(int minutes, IntensityBasis basis, BigDecimal km, BigDecimal speedKmh,
                                      BigDecimal met) {
        return new WorkoutDetail(WorkoutMode.TIME, minutes, km, null, null, null, basis, null, speedKmh, met, null, null);
    }

    /** 헬스. 체감 강도로 MET를 정하고(종목 MET × 0.7·1.0·1.2), 1세트 시간은 횟수로 정한다. */
    public static WorkoutDetail sets(int sets, int reps, BigDecimal liftedKg, WeightSide side, Intensity intensity,
                                     BigDecimal met) {
        // 번갈아 하면 한 세트에 양쪽을 따로 하므로 움직이는 횟수(= 세트 시간)가 두 배가 된다
        return new WorkoutDetail(WorkoutMode.SETS, null, null, sets, reps, liftedKg, null, intensity, null, met,
                com.fitlog.common.Calculator.setMinutes(side.movementsPerSet(reps)), side);
    }

    /** 강도를 정하는 입력이 같은지(같으면 수정 시 MET snapshot을 유지한다). */
    boolean sameIntensityAs(IntensityBasis basis, Intensity intensity, BigDecimal speedKmh) {
        return this.basis == basis && this.intensity == intensity
                && (this.speedKmh == null ? speedKmh == null
                        : speedKmh != null && this.speedKmh.compareTo(speedKmh) == 0);
    }
}
