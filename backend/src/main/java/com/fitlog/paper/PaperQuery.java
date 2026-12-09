package com.fitlog.paper;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * PubMed 검색식 만들기. 논문은 영어라 자주 쓰는 한국어 낱말은 영어로 바꿔 찾는다(바꾼 검색어는 화면에 알린다).
 */
final class PaperQuery {

    static final int MAX_QUERY = 100;
    private static final Pattern HANGUL = Pattern.compile("[가-힣]");
    /** 긴 낱말을 먼저 바꾼다(간헐적 단식 → 단식보다 먼저) */
    private static final Map<String, String> KO_EN = new LinkedHashMap<>();

    static {
        put("간헐적 단식", "intermittent fasting");
        put("근비대", "muscle hypertrophy");
        put("근손실", "muscle loss");
        put("근감소증", "sarcopenia");
        put("근력 운동", "resistance training");
        put("근력운동", "resistance training");
        put("웨이트", "resistance training");
        put("근력", "muscle strength");
        put("근육", "muscle");
        put("유산소", "aerobic exercise");
        put("고강도 인터벌", "high-intensity interval training");
        put("인터벌", "interval training");
        put("달리기", "running");
        put("러닝", "running");
        put("마라톤", "marathon");
        put("수영", "swimming");
        put("자전거", "cycling");
        put("요가", "yoga");
        put("스트레칭", "stretching");
        put("체지방", "body fat");
        put("체중 감량", "weight loss");
        put("다이어트", "weight loss");
        put("감량", "weight loss");
        put("비만", "obesity");
        put("당뇨", "diabetes");
        put("고혈압", "hypertension");
        put("콜레스테롤", "cholesterol");
        put("심장", "cardiovascular");
        put("부상", "injury");
        put("회복", "recovery");
        put("수면", "sleep");
        put("스트레스", "stress");
        put("노화", "aging");
        put("노인", "older adults");
        put("단백질", "protein");
        put("탄수화물", "carbohydrate");
        put("지방", "dietary fat");
        put("당류", "sugars");
        put("나트륨", "sodium");
        put("식이섬유", "dietary fiber");
        put("비타민", "vitamin");
        put("미네랄", "minerals");
        put("크레아틴", "creatine");
        put("카페인", "caffeine");
        put("보충제", "dietary supplements");
        put("오메가3", "omega-3");
        put("수분", "hydration");
        put("케톤", "ketogenic diet");
        put("저탄고지", "ketogenic diet");
        put("지중해식", "Mediterranean diet");
        put("식단", "diet");
        put("단식", "fasting");
        put("열량", "energy intake");
        put("칼로리", "energy intake");
        put("대사", "metabolism");
        put("기초대사량", "basal metabolic rate");
        put("운동", "exercise");
        put("영양", "nutrition");
    }

    private static void put(String ko, String en) {
        KO_EN.put(ko, en);
    }

    private PaperQuery() {
    }

    /** 사용자가 쓴 검색어를 PubMed 검색어로(한국어 낱말 번역). 바꿀 수 없는 한국어는 그대로 남긴다. */
    static String translate(String q) {
        if (q == null) {
            return "";
        }
        String s = q.replaceAll("\\p{Cntrl}", " ").strip();
        if (s.length() > MAX_QUERY) {
            s = s.substring(0, MAX_QUERY);
        }
        if (!HANGUL.matcher(s).find()) {
            return s;
        }
        // 긴 낱말부터
        List<Map.Entry<String, String>> entries = new ArrayList<>(KO_EN.entrySet());
        entries.sort((a, b) -> b.getKey().length() - a.getKey().length());
        for (Map.Entry<String, String> e : entries) {
            s = s.replace(e.getKey(), " " + e.getValue() + " ");
        }
        return s.replaceAll("\\s+", " ").strip();
    }

    static boolean hasHangul(String s) {
        return s != null && HANGUL.matcher(s).find();
    }

    /** 분야 AND (검색어) AND 연구 종류 AND 초록 있음 [AND 무료 전문] */
    static String term(PaperCategory category, String translated, PaperEvidence evidence, boolean freeFullText) {
        StringBuilder t = new StringBuilder(category.term());
        if (translated != null && !translated.isBlank()) {
            t.append(" AND (").append(translated).append(')');
        }
        if (evidence.term() != null) {
            t.append(" AND ").append(evidence.term());
        }
        t.append(" AND hasabstract");
        if (freeFullText) {
            t.append(" AND free full text[sb]");
        }
        return t.toString();
    }
}
