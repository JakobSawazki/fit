const restzeit = document.getElementById('restzeit');
if (restzeit) {
  const values = ['woche', 'fuenf', 'drei', 'morgen'];
  const plans = new Map(values.map(value => [value, document.getElementById('plan-' + value)]));
  const selector = restzeit.closest('.selector');
  const selectPlan = () => {
    const active = plans.get(restzeit.value) || plans.get('woche');
    for (const plan of plans.values()) {
      if (plan) plan.open = plan === active;
    }
  };
  if (selector && [...plans.values()].every(Boolean)) {
    selector.hidden = false;
    restzeit.addEventListener('change', selectPlan);
    for (const [value, plan] of plans) {
      plan.addEventListener('toggle', () => {
        if (plan.open && restzeit.value !== value) {
          restzeit.value = value;
          selectPlan();
        }
      });
    }
    selectPlan();
  }
}
