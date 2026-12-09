package com.fitlog.paper;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/** 크기 제한(LRU)과 유효 시간이 있는 작은 메모리 캐시. 외부 API 호출 수를 줄인다. */
final class TtlCache<K, V> {

    private record Entry<V>(V value, Instant expires) {
    }

    private final Duration ttl;
    private final Clock clock;
    private final LinkedHashMap<K, Entry<V>> map;

    TtlCache(int maxSize, Duration ttl, Clock clock) {
        this.ttl = ttl;
        this.clock = clock;
        this.map = new LinkedHashMap<>(16, 0.75f, true) {
            @Override
            protected boolean removeEldestEntry(Map.Entry<K, TtlCache.Entry<V>> eldest) {
                return size() > maxSize;
            }
        };
    }

    synchronized Optional<V> get(K key) {
        Entry<V> e = map.get(key);
        if (e == null) {
            return Optional.empty();
        }
        if (clock.instant().isAfter(e.expires())) {
            map.remove(key);
            return Optional.empty();
        }
        return Optional.of(e.value());
    }

    synchronized void put(K key, V value) {
        map.put(key, new Entry<>(value, clock.instant().plus(ttl)));
    }
}
