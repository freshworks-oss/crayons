import { newE2EPage } from '@stencil/core/testing';

describe('fw-fb-field-lookup', () => {
  const targetObjects = [
    { value: 1, text: 'Ticket', isNative: true },
    { value: 2, text: 'Contact', isNative: true },
  ];

  it('renders the target select with the static options and no search behavior when targetSelectProps is not set', async () => {
    const page = await newE2EPage();
    await page.setContent('<fw-fb-field-lookup></fw-fb-field-lookup>');
    await page.$eval(
      'fw-fb-field-lookup',
      (elm: any, { targetObjects }) => {
        elm.formValues = { isNew: true };
        elm.targetObjects = targetObjects;
      },
      { targetObjects }
    );
    await page.waitForChanges();

    const targetSelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-target-select'
    );
    expect(targetSelect).toBeTruthy();

    const search = await targetSelect.getProperty('search');
    const debounceTimer = await targetSelect.getProperty('debounceTimer');
    // unset targetSelectProps (defaults to {}) means neither prop is forwarded - fw-select falls back to its
    // own default local-filter search and default debounceTimer, i.e. today's behavior, unchanged.
    expect(search).toBeFalsy();
    expect(debounceTimer).toBe(300);
  });

  it('threads a custom search function + debounceTimer from targetSelectProps onto the target select', async () => {
    const page = await newE2EPage();
    await page.setContent('<fw-fb-field-lookup></fw-fb-field-lookup>');
    await page.$eval(
      'fw-fb-field-lookup',
      (elm: any, { targetObjects }) => {
        elm.formValues = { isNew: true };
        elm.targetObjects = targetObjects;
        elm.targetSelectProps = {
          debounceTimer: 0,
          search: () =>
            Promise.resolve([{ value: 99, text: 'Searched Custom Object' }]),
        };
      },
      { targetObjects }
    );
    await page.waitForChanges();

    const targetSelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-target-select'
    );
    expect(await targetSelect.getProperty('debounceTimer')).toBe(0);

    const searchResults = await page.$eval('fw-fb-field-lookup', (elm: any) => {
      const select = elm.shadowRoot.querySelector(
        '.fb-field-lookup-target-select'
      );
      if (typeof select.search !== 'function') {
        return null;
      }
      return select.search('a');
    });
    expect(searchResults).toEqual([
      { value: 99, text: 'Searched Custom Object' },
    ]);
  });

  it('shows sub-category select when the chosen target has inventory categories', async () => {
    const inventoryTargets = [
      {
        value: 'd42_inventory',
        text: 'Inventory',
        isNative: true,
        has_sub_categories: true,
        subCategories: [
          { value: 10, text: 'Assets', isNative: true },
          { value: 12, text: 'Devices', isNative: true },
        ],
      },
    ];
    const page = await newE2EPage();
    await page.setContent('<fw-fb-field-lookup></fw-fb-field-lookup>');
    await page.$eval(
      'fw-fb-field-lookup',
      (elm: any, { inventoryTargets }) => {
        elm.formValues = { isNew: true };
        elm.targetObjects = inventoryTargets;
      },
      { inventoryTargets }
    );
    await page.waitForChanges();

    const targetSelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-target-select'
    );
    await targetSelect.triggerEvent('fwChange', {
      detail: { value: 'd42_inventory' },
    });
    await page.waitForChanges();

    const subCategorySelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-sub-category-select'
    );
    expect(subCategorySelect).toBeTruthy();
    expect(await subCategorySelect.getProperty('options')).toEqual(
      inventoryTargets[0].subCategories
    );
  });

  it('does not show sub-category select for a standard numeric target', async () => {
    const page = await newE2EPage();
    await page.setContent('<fw-fb-field-lookup></fw-fb-field-lookup>');
    await page.$eval(
      'fw-fb-field-lookup',
      (elm: any, { targetObjects }) => {
        elm.formValues = { isNew: true };
        elm.targetObjects = targetObjects;
      },
      { targetObjects }
    );
    await page.waitForChanges();

    const targetSelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-target-select'
    );
    await targetSelect.triggerEvent('fwChange', { detail: { value: 1 } });
    await page.waitForChanges();

    const subCategorySelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-sub-category-select'
    );
    expect(subCategorySelect).toBeFalsy();
  });

  it('emits fwChange with subCategory when a sub-category is selected', async () => {
    const inventoryTargets = [
      {
        value: 'd42_inventory',
        text: 'Inventory',
        isNative: true,
        has_sub_categories: true,
        subCategories: [{ value: 10, text: 'Assets', isNative: true }],
      },
    ];
    const page = await newE2EPage();
    await page.setContent('<fw-fb-field-lookup></fw-fb-field-lookup>');
    const fwChange = await page.spyOnEvent('fwChange');
    await page.$eval(
      'fw-fb-field-lookup',
      (elm: any, { inventoryTargets }) => {
        elm.formValues = { isNew: true };
        elm.targetObjects = inventoryTargets;
      },
      { inventoryTargets }
    );
    await page.waitForChanges();

    const targetSelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-target-select'
    );
    await targetSelect.triggerEvent('fwChange', {
      detail: { value: 'd42_inventory' },
    });
    await page.waitForChanges();

    const subCategorySelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-sub-category-select'
    );
    await subCategorySelect.triggerEvent('fwChange', { detail: { value: 10 } });
    await page.waitForChanges();

    expect(fwChange).toHaveReceivedEvent();
    const lastChange = fwChange.events[fwChange.events.length - 1].detail.value;
    expect(lastChange.target).toBe('d42_inventory');
    expect(lastChange.subCategory).toBe(10);
    expect(lastChange.relationship).toBe('many_to_one');
  });

  it('marks sub-category select as error when showErrors is true and value is empty', async () => {
    const inventoryTargets = [
      {
        value: 'd42_inventory',
        text: 'Inventory',
        isNative: true,
        has_sub_categories: true,
        subCategories: [{ value: 10, text: 'Assets', isNative: true }],
      },
    ];
    const page = await newE2EPage();
    await page.setContent('<fw-fb-field-lookup></fw-fb-field-lookup>');
    await page.$eval(
      'fw-fb-field-lookup',
      (elm: any, { inventoryTargets }) => {
        elm.formValues = { isNew: true };
        elm.targetObjects = inventoryTargets;
        elm.showErrors = true;
      },
      { inventoryTargets }
    );
    await page.waitForChanges();

    const targetSelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-target-select'
    );
    await targetSelect.triggerEvent('fwChange', {
      detail: { value: 'd42_inventory' },
    });
    await page.waitForChanges();

    const subCategorySelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-sub-category-select'
    );
    expect(await subCategorySelect.getProperty('state')).toBe('error');
  });

  it('clears sub-category when the inventory grouping target changes', async () => {
    const inventoryTargets = [
      {
        value: 'd42_inventory',
        text: 'Inventory',
        isNative: true,
        has_sub_categories: true,
        subCategories: [{ value: 10, text: 'Assets', isNative: true }],
      },
      { value: 2, text: 'Contact', isNative: true },
    ];
    const page = await newE2EPage();
    await page.setContent('<fw-fb-field-lookup></fw-fb-field-lookup>');
    await page.$eval(
      'fw-fb-field-lookup',
      (elm: any, { inventoryTargets }) => {
        elm.formValues = { isNew: true };
        elm.targetObjects = inventoryTargets;
      },
      { inventoryTargets }
    );
    await page.waitForChanges();

    const targetSelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-target-select'
    );
    await targetSelect.triggerEvent('fwChange', {
      detail: { value: 'd42_inventory' },
    });
    await page.waitForChanges();

    const subCategorySelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-sub-category-select'
    );
    await subCategorySelect.triggerEvent('fwChange', { detail: { value: 10 } });
    await page.waitForChanges();

    await targetSelect.triggerEvent('fwChange', { detail: { value: 2 } });
    await page.waitForChanges();

    const clearedSubCategorySelect = await page.find(
      'fw-fb-field-lookup >>> .fb-field-lookup-sub-category-select'
    );
    expect(clearedSubCategorySelect).toBeFalsy();

    const lookupComponent = await page.find('fw-fb-field-lookup');
    expect(await lookupComponent.getProperty('dataResponse')).toEqual(
      expect.objectContaining({
        target: 2,
        subCategory: '',
      })
    );
  });
});
