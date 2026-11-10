import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const Sentry = createRequire(import.meta.url)('@sentry/nextjs');
import { scrubSentryEvent, sentryDataCollection } from '../src/lib/sentry-privacy.ts';

test('private request and account fields are removed while Chrome and stack details remain', () => {
 const event = scrubSentryEvent({
  user:{email:'seller@example.invalid',ip_address:'127.0.0.1'}, extra:{password:'secret'}, breadcrumbs:[{message:'secret'}],
  request:{url:'https://user:password@example.invalid/edit?token=secret#private',method:'POST',headers:{Authorization:'Bearer secret'},data:{password:'secret'},cookies:'session=secret'},
  contexts:{browser:{name:'Chrome',version:'155',private:'secret'},state:{form:'secret'}},
  exception:{values:[{type:'NotFoundError',value:'insertBefore seller@example.invalid token=secret 123.456.789-00',stacktrace:{frames:[{filename:'/button.js?token=secret',lineno:42,vars:{password:'secret'}}]}}]},
 });
 const report=JSON.stringify(event);
 for(const value of ['secret','seller@example.invalid','123.456.789-00','user:password']) assert.ok(!report.includes(value),value);
 assert.equal(event.exception.values[0].type,'NotFoundError');
 assert.equal(event.exception.values[0].stacktrace.frames[0].lineno,42);
 assert.deepEqual(event.contexts.browser,{name:'Chrome',version:'155'});
 assert.equal(event.request.url,'https://example.invalid/edit');
});

test('the real Sentry transport receives only a scrubbed error envelope', async () => {
 const envelopes=[];
 Sentry.init({dsn:'https://public@example.invalid/1',defaultIntegrations:false,dataCollection:sentryDataCollection,beforeSend:scrubSentryEvent,transport:()=>({send:async envelope=>{envelopes.push(envelope);return {};},flush:async()=>true})});
 Sentry.captureEvent({exception:{values:[{type:'Error',value:'integration smoke'}]},request:{url:'https://example.invalid/?token=secret',headers:{Authorization:'secret'},data:{cpf:'secret'}},user:{email:'seller@example.invalid'}});
 await Sentry.flush(2000);
 const events=envelopes.flatMap(envelope=>envelope[1]).filter(item=>item[0].type==='event');
 assert.equal(events.length,1);
 assert.ok(!JSON.stringify(events).includes('secret'));
 assert.ok(!JSON.stringify(events).includes('seller@example.invalid'));
 await Sentry.close(2000);
});
