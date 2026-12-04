const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const selector = {hidden:true};
function element(other={}) {
  return {...other,events:{},addEventListener(e,fn){this.events[e]=fn;}};
}
const choice=element({value:'woche',closest:()=>selector});
const values=['woche','fuenf','drei','morgen'];
const plans=Object.fromEntries(values.map(v=>['plan-'+v,element({open:false})]));
const nodes={restzeit:choice,...plans};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/lernplan.js'),'utf8'),{document:{getElementById:id=>nodes[id]}});
assert.equal(selector.hidden,false);
function active(){return values.filter(v=>plans['plan-'+v].open);}
assert.deepEqual(active(),['woche']);
for(const value of values){choice.value=value;choice.events.change();assert.deepEqual(active(),[value]);}
plans['plan-fuenf'].open=true; plans['plan-fuenf'].events.toggle();
assert.equal(choice.value,'fuenf');assert.deepEqual(active(),['fuenf']);
choice.value='unknown'; choice.events.change();assert.deepEqual(active(),['woche']);
console.log('OK: Wochen-, Fünf-Tage-, Drei-Tage- und Morgen-Plan; direkte Auswahl und Fallback.');
