const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const groups = ['b','a','b'].map(answer => {
  const values = ['a','b'].map(value => ({value, checked:false, focus(){this.focused = true;}}));
  const output = {};
  return { values, output, dataset:{answer, feedback:'Tipp'},
    querySelector(selector){return selector === 'output' ? output : values.find(x=>x.checked);},
    querySelectorAll(){return values;}
  };
});
const quiz = { hidden:true, querySelectorAll:()=>groups, querySelector:()=>groups[0].values[0]};
const result = {focus(){this.focused=true;}};
const button = ()=>({addEventListener(_,fn){this.click=fn;}});
const controls = {quiz,ergebnis:result,pruefen:button(),reset:button()};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../assets/kurztest.js'),'utf8'),{document:{getElementById:id=>controls[id]}});
assert.equal(quiz.hidden,false);
controls.pruefen.click(); assert.equal(result.textContent,'3 von 3 noch offen.');
groups[0].values[1].checked=true; groups[1].values[1].checked=true; groups[2].values[1].checked=true;
controls.pruefen.click(); assert.equal(result.textContent,'2 von 3 richtig.');
assert.equal(groups[1].output.textContent,'Noch nicht. Tipp');
groups[1].values[1].checked=false; groups[1].values[0].checked=true;
controls.pruefen.click(); assert.equal(result.textContent,'3 von 3 richtig.');
controls.reset.click(); assert.equal(result.textContent,''); assert.equal(groups.some(g=>g.values.some(x=>x.checked)),false);
assert.equal(groups[0].values[0].focused,true);
console.log('OK: leere, falsche und richtige Antworten, Ergebnis und Neustart.');
