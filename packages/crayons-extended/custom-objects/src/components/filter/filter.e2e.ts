import { newE2EPage } from '@stencil/core/testing';

const FROM = '2026-12-16T03:30:00.000Z';
const TO = '2026-12-17T03:30:00.000Z';

const filters = {
  starts_at: {
    text: 'Starts at',
    type: 'DATE_TIME',
    controlProps: {
      placeholder: 'DD MMM YYYY HH:MM A',
      timeFormat: 'hh:mm a',
      timeProps: { interval: 30 },
    },
  },
};

const conditionSchema = {
  DATE_TIME: {
    isBetween: { text: 'is between', type: 'DATE_TIME_RANGE', default: true },
    isEmpty: { text: 'is empty' },
  },
};

describe('fw-filter DATE_TIME condition', () => {
  let page;

  const setup = async (value) => {
    page = await newE2EPage();
    await page.emulateTimezone('Asia/Kolkata');
    await page.setContent('<div id="root"></div>');
    await page.evaluate(
      (props) => {
        const filter: any = document.createElement('fw-filter');
        Object.assign(filter, props);
        document.getElementById('root').appendChild(filter);
      },
      { filters, conditionSchema, value }
    );
    await page.waitForChanges();
    await page.waitForTimeout(300);
    await page.waitForChanges();
  };

  // Runs in the browser with the date-time picker of the rendered condition.
  const inPicker = async (callback, ...args) => {
    const result = await page.evaluate(
      (fnString, fnArgs) => {
        const picker = document
          .querySelector('fw-filter')
          .shadowRoot.querySelector('fw-filter-condition')
          .shadowRoot.querySelector('fw-date-condition')
          ?.shadowRoot.querySelector('fw-datepicker');
        return new Function(`return (${fnString})(...arguments)`)(
          picker,
          ...fnArgs
        );
      },
      callback.toString(),
      args
    );
    await page.waitForChanges();
    return result;
  };

  const getValue = () =>
    page.evaluate(() =>
      (document.querySelector('fw-filter') as any)
        .getValue()
        .then((value) => ({ value }))
        .catch((error) => ({ error }))
    );

  const getError = () =>
    inPicker(({ state, errorText }) => (state === 'error' ? errorText : ''));

  const open = () =>
    inPicker((picker) =>
      picker.shadowRoot.querySelector('[role="combobox"]').click()
    );

  const clickDay = (day) =>
    inPicker((picker, day) => {
      const cells: any[] = Array.from(
        picker.shadowRoot
          .querySelector('.cc-body')
          .querySelectorAll('.c-day-container:not(.disabled) .cdc-day span')
      );
      cells.find((el) => el.innerText.trim() === String(day)).click();
    }, day);

  const setTime = (side, value) =>
    inPicker(
      (picker, side, value) => {
        picker.shadowRoot.querySelector(`.${side}-time-selector`).dispatchEvent(
          new CustomEvent('fwChange', {
            detail: { value },
            bubbles: true,
            composed: true,
          })
        );
      },
      side,
      value
    );

  const update = () =>
    inPicker((picker) =>
      picker.shadowRoot
        .querySelector('.update-range-value')
        .shadowRoot.querySelector('button')
        .click()
    );

  const saved = {
    starts_at: { condition: 'isBetween', value: { from: FROM, to: TO } },
  };

  it('shows the saved range in local time in a single picker', async () => {
    await setup(saved);
    expect(
      await inPicker((picker) => ({
        value: picker.value,
        count: picker.getRootNode().querySelectorAll('fw-datepicker').length,
      }))
    ).toEqual({
      value: '16 Dec 2026 09:00 AM to 17 Dec 2026 09:00 AM',
      count: 1,
    });
    expect(await getValue()).toEqual({ value: saved });
  });

  it('requires both the start and the end', async () => {
    await setup({ starts_at: {} });
    expect(await getValue()).toEqual({ error: 'Invalid Filter' });
    await page.waitForChanges();
    expect(await getError()).toBe('Value is required');

    await open();
    await clickDay(10);
    await update();
    expect(await getValue()).toEqual({ error: 'Invalid Filter' });
    expect(await getError()).toBe('Value is required');
  });

  it('emits the picked local range in UTC', async () => {
    await setup(saved);
    await open();
    await clickDay(20);
    await clickDay(22);
    await setTime('from', '10:30');
    await setTime('to', '18:00');
    await update();
    expect(await getError()).toBe('');
    expect(await getValue()).toEqual({
      value: {
        starts_at: {
          condition: 'isBetween',
          value: {
            from: '2026-12-20T05:00:00.000Z',
            to: '2026-12-22T12:30:00.000Z',
          },
        },
      },
    });
  });

  it('requires the end to be strictly greater than the start and recovers once corrected', async () => {
    await setup(saved);
    await open();
    await clickDay(20);
    await clickDay(20);
    await setTime('from', '10:30');
    await setTime('to', '10:30');
    await update();
    expect(await getError()).toBe('Must be greater than 20 Dec 2026 10:30 AM');
    expect(await getValue()).toEqual({ error: 'Invalid Filter' });

    await open();
    await setTime('to', '11:00');
    await update();
    expect(await getError()).toBe('');
    expect(await getValue()).toEqual({
      value: {
        starts_at: {
          condition: 'isBetween',
          value: {
            from: '2026-12-20T05:00:00.000Z',
            to: '2026-12-20T05:30:00.000Z',
          },
        },
      },
    });
  });

  it('does not need a value for isEmpty', async () => {
    await setup({ starts_at: { condition: 'isEmpty' } });
    expect(await inPicker((picker) => !picker)).toBe(true);
    const { value } = await getValue();
    expect(value.starts_at.condition).toBe('isEmpty');
  });
});
