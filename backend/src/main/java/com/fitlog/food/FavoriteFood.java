package com.fitlog.food;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.IdClass;
import jakarta.persistence.Table;
import java.io.Serializable;

/** 사용자가 즐겨찾기(★)한 음식. 공유 음식도 사용자별로 따로 표시한다. */
@Entity
@Table(name = "favorite_food")
@IdClass(FavoriteFood.Key.class)
public class FavoriteFood {

    @Id
    @Column(name = "user_id")
    private Long userId;

    @Id
    @Column(name = "food_id")
    private Long foodId;

    protected FavoriteFood() {
    }

    public record Key(Long userId, Long foodId) implements Serializable {
        public Key() {
            this(null, null);
        }
    }
}
