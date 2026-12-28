import unittest
from unittest.mock import patch
from cloud_results_live import cancelled_payout

RACE = {'race_id': '202612088101', 'race_date': '2026-12-08', 'venue_name': '小倉', 'race_number': 1}
SOURCE = '<title>{} | 競輪データベース</title><div class="Race_Infomation_Box">本レースは中止となりました</div>'

class CancellationTitleTest(unittest.TestCase):
    def payout(self, title, missing=None):
        with patch('cloud_results_live.parse_payouts', return_value=([{'payout_status': 'refunded'}] * 5, missing or [])):
            return cancelled_payout(SOURCE.format(title), RACE, '2026-12-08T09:00:00Z', 'fixture')

    def test_padded_public_title_and_unpadded_variant(self):
        for day in ('08', '8'):
            with self.subTest(day=day):
                payout = self.payout(f'2026年12月{day}日 小倉競輪 スポーツ報知杯×ＨＰＣＪＣ FI 1R 一　般')
                self.assertEqual(payout['race_id'], RACE['race_id'])
                self.assertTrue(payout['race_cancelled'])

    def test_wrong_date_venue_or_race_still_rejected(self):
        for title in ('2026年12月18日 小倉競輪 FI 1R',
                      '2026年12月08日 久留米競輪 FI 1R',
                      '2026年12月08日 小倉競輪 FI 11R'):
            with self.subTest(title=title), self.assertRaisesRegex(ValueError, 'identity mismatch'):
                self.payout(title)

    def test_incomplete_refund_still_rejected(self):
        with self.assertRaisesRegex(ValueError, 'refund evidence incomplete'):
            self.payout('2026年12月08日 小倉競輪 FI 1R', missing=['wide'])
