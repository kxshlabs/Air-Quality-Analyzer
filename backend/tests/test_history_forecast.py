import json
import unittest
from unittest.mock import MagicMock, patch

import pandas as pd

from backend.src.cleaning import evaluate_quality
from backend.src.data_fetch import shape_forecast
from backend.src.db_writer import COLLECTION_NAME, HISTORY_COLLECTION_NAME, write_aqi_data


class TestForecastAndQuality(unittest.TestCase):
    def test_shape_forecast_merges_by_date(self):
        daily = {"pm25": [{"day": "2026-12-27", "avg": 80}], "uvi": [{"day": "2026-12-27", "avg": 2}]}
        self.assertEqual(json.loads(shape_forecast(daily)),
                         [{"date": "2026-12-27", "pm25_avg": 80, "uvi_avg": 2}])

    def test_all_six_pollutants_is_good(self):
        self.assertEqual([evaluate_quality(n) for n in (6, 4, 2)], ["good", "partial", "poor"])


class TestDbWriterHistoryMocked(unittest.TestCase):
    def test_write_aqi_data_upserts_history_only_for_valid_date_and_aqi(self):
        df = pd.DataFrame([
            {
                "city": "Delhi",
                "date": "2026-12-26 10:00:00",
                "aqi": 180.0,
                "forecast": json.dumps([{"date": "2026-12-27", "pm25_avg": 160}]),
            },
            {
                "city": "NoAqiCity",
                "date": "2026-12-26 10:00:00",
                "aqi": None,
                "forecast": None,
            },
            {
                "city": "NoDateCity",
                "date": None,
                "aqi": 50.0,
                "forecast": None,
            },
        ])

        snapshots_col = MagicMock()
        snapshots_col.bulk_write.return_value = MagicMock(upserted_count=3, modified_count=0)
        history_col = MagicMock()
        history_col.bulk_write.return_value = MagicMock(upserted_count=1)
        mock_db = {COLLECTION_NAME: snapshots_col, HISTORY_COLLECTION_NAME: history_col}
        mock_client = MagicMock()
        mock_client.__getitem__.return_value = mock_db

        with patch("backend.src.db_writer.get_db_client", return_value=mock_client):
            processed = write_aqi_data(df)

        self.assertEqual(processed, 3)
        snapshots_col.bulk_write.assert_called_once()
        history_col.bulk_write.assert_called_once()

        history_ops = history_col.bulk_write.call_args[0][0]
        self.assertEqual(len(history_ops), 1)
        op = history_ops[0]
        self.assertEqual(op._filter, {"city": "Delhi", "date": "2026-12-26 10:00:00"})
        self.assertEqual(
            op._doc,
            {"$setOnInsert": {"city": "Delhi", "date": "2026-12-26 10:00:00", "aqi": 180.0}},
        )
        self.assertTrue(op._upsert)
        mock_client.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
