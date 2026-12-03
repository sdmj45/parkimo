-- 反馈带位置：街段反馈（place_id 为街段要素 id，如 pl-139-0）需要坐标，后台才能在地图上定位到那一段
ALTER TABLE feedback ADD COLUMN lat REAL;
ALTER TABLE feedback ADD COLUMN lon REAL;
