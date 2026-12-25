import base64
from datetime import date, timedelta
import json
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from server import make_server, initialize


PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=')


class ApiTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.db = Path(self.temp.name) / 'test.db'
        self.server = make_server(self.db, port=0)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()
        self.base = f'http://127.0.0.1:{self.server.server_port}'

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.temp.cleanup()

    def request(self, path, method='GET', data=None, headers=None):
        req = Request(self.base + path, method=method, data=json.dumps(data).encode() if data is not None else None,
                      headers={'Content-Type': 'application/json', **(headers or {})})
        try:
            res = urlopen(req)
        except HTTPError as error:
            res = error
        with res:
            raw = res.read()
            return res.status, json.loads(raw) if 'application/json' in res.headers.get('Content-Type', '') else raw

    def report(self, **changes):
        return dict(initiative_id='pets', name='Luna', kind='cat', status='missing',
                    location='Heredia, San Rafael', last_seen='2026-01-01',
                    description='Gata gris con collar verde.', contact='familia@example.test', **changes)

    def create(self, data=None):
        status, body = self.request('/api/reports', 'POST', data or self.report())
        self.assertEqual(status, 201, body)
        return body['id']

    def test_report_crud_photo_and_persistence(self):
        data = self.report(photo='data:image/png;base64,' + base64.b64encode(PNG).decode())
        key = self.create(data)
        status, records = self.request('/api/reports')
        self.assertEqual(status, 200)
        self.assertEqual(records[0]['name'], 'Luna')
        self.assertEqual(records[0]['has_photo'], 1)
        self.assertNotIn('photo', records[0])
        self.assertEqual(self.request(f'/api/reports/{key}/photo'), (200, PNG))
        data.pop('photo')
        data['status'] = 'reunited'
        self.assertEqual(self.request(f'/api/reports/{key}', 'PUT', data)[0], 200)
        self.assertEqual(self.request(f'/api/reports/{key}/photo'), (200, PNG))
        initialize(self.db)
        self.assertEqual(self.request(f'/api/reports/{key}')[1]['status'], 'reunited')
        data['photo'] = None
        self.assertEqual(self.request(f'/api/reports/{key}', 'PUT', data)[0], 200)
        self.assertEqual(self.request(f'/api/reports/{key}/photo')[0], 404)
        self.assertEqual(self.request(f'/api/reports/{key}', 'DELETE', {})[0], 200)
        self.assertEqual(self.request(f'/api/reports/{key}')[0], 404)

    def test_initiative_crud_and_delete_persisted(self):
        status, body = self.request('/api/initiatives', 'POST', {'name':'Mi barrio', 'category':'general', 'description':'Ayuda comunitaria'})
        self.assertEqual(status, 201)
        key = body['id']
        self.assertEqual(self.request(f'/api/initiatives/{key}', 'PUT', {'name':'Mi comunidad', 'category':'pets'})[0], 200)
        self.assertEqual(self.request(f'/api/initiatives/{key}')[1]['name'], 'Mi comunidad')
        self.assertEqual(self.request(f'/api/initiatives/{key}', 'DELETE', {})[0], 200)
        self.assertEqual(self.request('/api/initiatives/pets', 'DELETE', {})[0], 200)
        initialize(self.db)
        self.assertEqual(self.request('/api/initiatives/pets')[0], 404)

    def test_nonempty_initiative_cannot_delete_or_change_category(self):
        self.create()
        self.assertEqual(self.request('/api/initiatives/pets', 'DELETE', {})[0], 409)
        self.assertEqual(self.request('/api/initiatives/pets', 'PUT', {'name':'Mascotas', 'category':'people'})[0], 400)

    def test_people_require_explicit_consent(self):
        data=self.report()
        data.update(initiative_id='people', kind='person', name='Reporte de prueba')
        self.assertEqual(self.request('/api/reports', 'POST', data)[0], 400)
        data['consent']=True
        key=self.create(data)
        data['consent']='true'
        self.assertEqual(self.request(f'/api/reports/{key}', 'PUT', data)[0], 400)

    def test_invalid_reports_do_not_write(self):
        cases=[{'kind':'person'}, {'status':'inventado'}, {'initiative_id':'missing'}, {'last_seen':'no-fecha'},
               {'last_seen':(date.today()+timedelta(days=1)).isoformat()}, {'name':' '}, {'contact':''},
               {'photo':'data:image/svg+xml;base64,PHN2Zz4='}, {'photo':'data:image/png;base64,aW52YWxpZA=='},
               {'photo':'data:image/png;base64,!!!!'}, {'description':4}]
        for change in cases:
            with self.subTest(change=change):
                data=self.report();data.update(change)
                self.assertEqual(self.request('/api/reports','POST',data)[0],400)
        self.assertEqual(self.request('/api/reports')[1],[])

    def test_failed_edit_rolls_back_all_fields(self):
        key=self.create()
        data=self.report();data.update(name='Cambio inválido', photo='data:image/png;base64,bad')
        self.assertEqual(self.request(f'/api/reports/{key}', 'PUT', data)[0],400)
        self.assertEqual(self.request(f'/api/reports/{key}')[1]['name'],'Luna')

    def test_cross_origin_write_rejected(self):
        self.assertEqual(self.request('/api/reports','POST', self.report(), {'Origin':'https://other.example'})[0],400)

    def test_static_and_unknown_routes(self):
        status, html=self.request('/')
        self.assertEqual(status,200)
        self.assertIn(b'Aid Network',html)
        self.assertEqual(self.request('/../server.py')[0],404)
        self.assertEqual(self.request('/api/unknown')[0],404)
        self.assertEqual(self.request('/api/reports/missing','DELETE',{})[0],404)


if __name__ == '__main__':
    unittest.main()
