"""Alert engine for generating and managing alerts."""
import logging
from datetime import datetime
from typing import Dict, List, Optional, Tuple

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class AlertEngine:
    """Generate alerts based on model predictions."""

    def __init__(
        self,
        critical_threshold: float = settings.alert_critical_threshold,
        warning_threshold: float = settings.alert_warning_threshold,
    ):
        self.critical_threshold = critical_threshold
        self.warning_threshold = warning_threshold

    def classify_hazard(
        self,
        hazard_prob: float,
        wind_speed: float = 0.0,
        wave_hs: float = 0.0,
        mslp: float = 1010.0,
        gust: float = 0.0,
    ) -> Tuple[str, str]:
        """Classify hazard based on sensor values and ML probability."""

        # Condition 1: Extreme wind speed
        if wind_speed > 25.0:
            return "critical", "CRITICAL HAZARD - Storm-force winds detected"

        # Condition 2: Extreme gust
        if gust > 32.0:
            return "critical", "CRITICAL HAZARD - Extreme gust speed detected"

        # Condition 3: Deep low pressure
        if mslp < 985.0:
            return "critical", "CRITICAL HAZARD - Deep low pressure, storm surge risk"

        # Condition 4: High wave height
        if wave_hs > 4.0:
            return "critical", "CRITICAL HAZARD - Wave height exceeds 4m"
        elif wave_hs > 2.5:
            return "warning", "WARNING - Significant wave height detected"

        # Condition 5: Strong winds
        if wind_speed > 15.0:
            return "warning", "WARNING - Strong winds detected"

        # Condition 6: ML probability
        if hazard_prob >= self.critical_threshold:
            return "critical", "CRITICAL HAZARD - Seek safe harbor immediately"
        elif hazard_prob >= self.warning_threshold:
            return "warning", "WARNING - Severe weather approaching"
        else:
            return "safe", "Safe conditions"

    async def create_alert(
        self,
        boat_id: str,
        lat: float,
        lon: float,
        hazard_prob: float,
        model_explanation: List[Dict],
        session: AsyncSession,
        wind_speed: float = 0.0,
        wave_hs: float = 0.0,
        mslp: float = 1010.0,
        gust: float = 0.0,
    ) -> Optional[int]:
        """Create alert in database."""

        severity, message = self.classify_hazard(
            hazard_prob=hazard_prob,
            wind_speed=wind_speed,
            wave_hs=wave_hs,
            mslp=mslp,
            gust=gust,
        )

        # Do not save if conditions are safe
        if severity == "safe":
            logger.info(f"Safe conditions for boat {boat_id}, no alert created")
            return None

        explanation_str = ", ".join(
            [f"{feat['feature']}: {feat['impact']:.2f}" for feat in model_explanation]
        )
        full_message = f"{message} | Features: {explanation_str}"

        try:
            stmt = text(
                """
                INSERT INTO alerts (timestamp, boat_id, severity, hazard_prob, location, message)
                VALUES (:timestamp, :boat_id, :severity, :hazard_prob, :location, :message)
                RETURNING id;
                """
            )

            result = await session.execute(
                stmt,
                {
                    "timestamp": datetime.utcnow(),
                    "boat_id": boat_id,
                    "severity": severity,
                    "hazard_prob": hazard_prob,
                    "location": f"{lat},{lon}",
                    "message": full_message,
                },
            )

            alert_id = result.scalar()
            await session.commit()
            logger.info(
                f"Alert created: id={alert_id}, boat={boat_id}, "
                f"severity={severity}, prob={hazard_prob:.2f}"
            )
            return alert_id

        except Exception as e:
            logger.error(f"Error creating alert: {e}")
            await session.rollback()
            return None

    async def publish_alert(
        self,
        boat_id: str,
        alert_id: int,
        severity: str,
        message: str,
    ) -> bool:
        """Publish alert via MQTT."""
        try:
            from mqtt_client import get_mqtt_client
            mqtt_client = get_mqtt_client()
            alert_payload = {
                "alert_id": alert_id,
                "boat_id": boat_id,
                "timestamp": datetime.utcnow().isoformat(),
                "severity": severity,
                "message": message,
            }
            return mqtt_client.publish_alert(boat_id, alert_payload)
        except Exception as e:
            logger.error(f"Error publishing alert: {e}")
            return False

    async def get_boats_in_region(
        self,
        lat: float,
        lon: float,
        radius_km: float,
        session: AsyncSession,
    ) -> List[Dict]:
        """Get boats within radius of location."""
        try:
            stmt = text(
                """
                SELECT boat_id, name
                FROM boats
                WHERE active = TRUE
                LIMIT 20;
                """
            )
            result = await session.execute(stmt)
            boats = [dict(row) for row in result.mappings()]
            return boats
        except Exception as e:
            logger.error(f"Error querying boats: {e}")
            return []


def get_alert_engine() -> AlertEngine:
    """Get alert engine instance."""
    return AlertEngine(
        critical_threshold=settings.alert_critical_threshold,
        warning_threshold=settings.alert_warning_threshold,
    )