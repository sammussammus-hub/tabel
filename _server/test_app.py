import os, json, io, uuid, tempfile, unittest
from unittest.mock import patch
import app

class Orders(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env=patch.dict(os.environ,dict(TABEL_DB=tmp.name+'/db',TABEL_ORIGIN='https://test.example',TABEL_VERSION='test',TABEL_LEGAL_SHA256='test',TABEL_FROM='test@example.org'))
        env.start()
        self.addCleanup(env.stop)
        self.key=str(uuid.uuid4())
        self.data={k:(v[:1] if k=='materials' else v[0]) for k,v in app.OPTIONS.items()}
        self.data.update(name='Тест',email='test@example.org',description='Пример',consent=True,consentVersion='test')

    def request(self,path='/api/orders',cookie=''):
        raw=json.dumps(self.data).encode()
        return app.dispatch(dict(PATH_INFO=path,REQUEST_METHOD='POST' if path.endswith('orders') else 'GET',HTTP_ORIGIN='https://test.example',CONTENT_TYPE='application/json',CONTENT_LENGTH=str(len(raw)),HTTP_IDEMPOTENCY_KEY=self.key,HTTP_COOKIE=cookie,**{'wsgi.input':io.BytesIO(raw)}))

    @patch.object(app,'configured',return_value=True)
    @patch.object(app,'notify')
    def test_paths(self,mail,_):
        for kind in ['Презентация','Мероприятие','Reels / Shorts']:
            self.key=str(uuid.uuid4());self.data['type']=kind
            code,body,headers=self.request()
            self.assertEqual(code,201)
            self.assertEqual(mail.call_args.args[0]['To'],app.TO)
            self.assertIn(body['number'],str(mail.call_args.args[0]['Subject']))
            self.assertEqual(self.request()[0],200)
            receipt=self.request('/api/receipt',headers[0][1].split(';')[0])[1]
            self.assertEqual(receipt['summary']['Тип видео'],kind)
        self.assertEqual(mail.call_count,3)
        self.assertEqual(self.request('/api/receipt')[0],404)

    @patch.object(app,'configured',return_value=True)
    @patch.object(app,'notify',side_effect=[app.DeliveryError(),None])
    def test_retry(self,mail,_):
        self.assertEqual(self.request()[0],503)
        self.assertEqual(self.request('/api/receipt','tabel_receipt='+self.key)[0],404)
        self.assertEqual(self.request()[0],201)
        self.assertEqual(mail.call_args_list[0].args[0]['Subject'],mail.call_args_list[1].args[0]['Subject'])

    def test_guards(self):
        self.assertFalse(app.configured())
        self.assertEqual(self.request()[0],503)
        self.data['consent']=False
        with self.assertRaises(ValueError):app.validate(self.data)

if __name__=='__main__':unittest.main()
