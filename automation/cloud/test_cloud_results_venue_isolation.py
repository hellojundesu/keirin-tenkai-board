import datetime as dt
import unittest
from unittest.mock import patch
from cloud_results_live import AcquisitionStop, FixtureProvider, acquire_day

DAY = '2026-12-26'
NOW = dt.datetime.fromisoformat('2026-12-28T00:00:00+09:00')
INDEX = '<li id="btn_jyoname_61"><a>玉野</a><li id="btn_jyoname_36"><a>小田原</a>'
PAGES = {
    'schedule-index-20261226': INDEX,
    'schedule-20261226-61': '<p>一覧なし</p>',
    'schedule-20261226-36': '<li id="racing_color_202612263601"><dd class="Race_Data">発走 12:34 7車</dd>',
    'result-202612263601': '<title>2026年12月26日 小田原競輪 1R</title><div class="Race_Infomation_Box">本レースは中止となりました</div>',
}

class ScheduleIsolationTest(unittest.TestCase):
    def test_one_unresolved_venue_does_not_block_others(self):
        provider = FixtureProvider(dict(PAGES))
        state = {}
        with patch('cloud_results_live.parse_payouts', return_value=([{'payout_status':'refunded'}]*5, [])):
            manifest, records = acquire_day(provider, DAY, state, now_jst=NOW)
        self.assertEqual(manifest['generation_status'], 'partial')
        self.assertEqual(manifest['day_state'], 'schedule_partial')
        self.assertFalse(manifest['expected_race_ids_complete'])
        self.assertEqual(set(manifest['unresolved_venues']), {'61'})
        self.assertEqual(manifest['expected_race_ids'], ['202612263601'])
        self.assertEqual([x['record_id'] for x in records], ['202612263601'])
        self.assertTrue(records[0]['payload']['race_cancelled'])
        self.assertNotIn('202612266101', state['days'][DAY]['races'])

    def test_every_venue_unresolved_is_error(self):
        pages = dict(PAGES, **{'schedule-20261226-36': '<p>一覧なし</p>'})
        with self.assertRaisesRegex(ValueError, '全開催場'):
            acquire_day(FixtureProvider(pages), DAY, {}, now_jst=NOW)

    def test_access_stop_never_continues(self):
        class Stop(FixtureProvider):
            def get(self, key, url):
                if key == 'schedule-20261226-61':
                    raise AcquisitionStop('stop HTTP 429')
                if key != 'schedule-index-20261226':
                    raise AssertionError('must not fetch another venue')
                return super().get(key, url)
        with self.assertRaises(AcquisitionStop):
            acquire_day(Stop(PAGES), DAY, {}, now_jst=NOW)
