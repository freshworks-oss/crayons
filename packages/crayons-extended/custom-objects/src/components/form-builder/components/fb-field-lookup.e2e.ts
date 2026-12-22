import { E2EPage, newE2EPage } from '@stencil/core/testing';

const TARGET_SELECT = '.fb-field-lookup-target-select';
const SUB_CATEGORY_SELECT = '.fb-field-lookup-sub-category-select';
const DESCRIPTION = '.fb-field-lookup-relationship-description';

const targetObjects = [
  { value: 1, text: 'Ticket', isNative: true },
  { value: 2, text: 'Contact', isNative: true },
];

const inventoryTarget = {
  value: 'd42_inventory',
  text: 'Inventory',
  isNative: true,
  has_sub_categories: true,
  subCategories: [
    { value: 10, text: 'Assets', isNative: true },
    { value: 12, text: 'Devices', isNative: true },
  ],
};

const setProps = async (page: E2EPage, props) => {
  await page.$eval(
    'fw-fb-field-lookup',
    (elm: any, props) => Object.assign(elm, props) && undefined,
    props
  );
  await page.waitForChanges();
};

const setupLookup = async (props) => {
  const page = await newE2EPage();
  await page.setContent('<fw-fb-field-lookup></fw-fb-field-lookup>');
  await setProps(page, props);
  return page;
};

const findInLookup = (page: E2EPage, selector: string) =>
  page.find(`fw-fb-field-lookup >>> ${selector}`);

const selectValue = async (page: E2EPage, selector: string, value) => {
  const select = await findInLookup(page, selector);
  await select.triggerEvent('fwChange', { detail: { value } });
  await page.waitForChanges();
};

describe('fw-fb-field-lookup', () => {
  it('renders the target select with the static options and no search behavior when targetSelectProps is not set', async () => {
    const page = await setupLookup({
      formValues: { isNew: true },
      targetObjects,
    });

    const targetSelect = await findInLookup(page, TARGET_SELECT);
    expect(targetSelect).toBeTruthy();

    // unset targetSelectProps (defaults to {}) means neither prop is forwarded - fw-select falls back to its
    // own default local-filter search and default debounceTimer, i.e. today's behavior, unchanged.
    expect(await targetSelect.getProperty('search')).toBeFalsy();
    expect(await targetSelect.getProperty('debounceTimer')).toBe(300);
  });

  it('threads a custom search function + debounceTimer from targetSelectProps onto the target select', async () => {
    const page = await setupLookup({
      formValues: { isNew: true },
      targetObjects,
    });
    // functions can't be serialized into the page, so the search prop is created inside it
    await page.$eval('fw-fb-field-lookup', (elm: any) => {
      elm.targetSelectProps = {
        debounceTimer: 0,
        search: () =>
          Promise.resolve([{ value: 99, text: 'Searched Custom Object' }]),
      };
    });
    await page.waitForChanges();

    const targetSelect = await findInLookup(page, TARGET_SELECT);
    expect(await targetSelect.getProperty('debounceTimer')).toBe(0);

    const searchResults = await page.$eval(
      'fw-fb-field-lookup',
      (elm: any, selector) =>
        elm.shadowRoot.querySelector(selector).search?.('a') ?? null,
      TARGET_SELECT
    );
    expect(searchResults).toEqual([
      { value: 99, text: 'Searched Custom Object' },
    ]);
  });

  it('shows the relationship description only while the selected target is a known one', async () => {
    const page = await setupLookup({
      formValues: { isNew: true },
      targetObjects,
    });

    await selectValue(page, TARGET_SELECT, 1);
    expect(await findInLookup(page, DESCRIPTION)).toBeTruthy();

    await selectValue(page, TARGET_SELECT, 99);
    expect(await findInLookup(page, DESCRIPTION)).toBeFalsy();
  });

  describe('sub-category select', () => {
    const setupInventoryLookup = (props = {}) =>
      setupLookup({
        formValues: { isNew: true },
        targetObjects: [inventoryTarget, ...targetObjects],
        ...props,
      });

    it('is shown when the chosen target has inventory categories', async () => {
      const page = await setupInventoryLookup();
      await selectValue(page, TARGET_SELECT, inventoryTarget.value);

      const subCategorySelect = await findInLookup(page, SUB_CATEGORY_SELECT);
      expect(subCategorySelect).toBeTruthy();
      expect(await subCategorySelect.getProperty('options')).toEqual(
        inventoryTarget.subCategories
      );
    });

    it('has the same width as the other association fields', async () => {
      const page = await setupInventoryLookup();
      await selectValue(page, TARGET_SELECT, inventoryTarget.value);

      const widths = await page.$eval(
        'fw-fb-field-lookup',
        (elm: any, selectors) =>
          (selectors as string[]).map((selector) =>
            Math.round(
              elm.shadowRoot.querySelector(selector).getBoundingClientRect()
                .width
            )
          ),
        [
          '.fb-field-lookup-input',
          '.fb-field-lookup-relationship-select',
          TARGET_SELECT,
          SUB_CATEGORY_SELECT,
        ]
      );
      expect(widths[0]).toBeGreaterThan(0);
      expect(new Set(widths).size).toBe(1);
    });

    it('is not shown for a standard numeric target', async () => {
      const page = await setupInventoryLookup();
      await selectValue(page, TARGET_SELECT, 1);

      expect(await findInLookup(page, SUB_CATEGORY_SELECT)).toBeFalsy();
    });

    it('emits fwChange with subCategory when a sub-category is selected', async () => {
      const page = await setupInventoryLookup();
      const fwChange = await page.spyOnEvent('fwChange');
      await selectValue(page, TARGET_SELECT, inventoryTarget.value);
      await selectValue(page, SUB_CATEGORY_SELECT, 10);

      expect(fwChange).toHaveReceivedEvent();
      expect(fwChange.lastEvent.detail.value).toEqual({
        relationship: 'many_to_one',
        target: 'd42_inventory',
        subCategory: 10,
      });
    });

    it('is marked as error when showErrors is true and value is empty', async () => {
      const page = await setupInventoryLookup({ showErrors: true });
      await selectValue(page, TARGET_SELECT, inventoryTarget.value);

      const subCategorySelect = await findInLookup(page, SUB_CATEGORY_SELECT);
      expect(await subCategorySelect.getProperty('state')).toBe('error');
    });

    it('shows the saved target and sub-category for an existing field, even when targets load late', async () => {
      const page = await setupLookup({
        formValues: { id: 1, related_entity_id: 10, field_options: {} },
      });
      await setProps(page, { targetObjects: [inventoryTarget] });

      const targetSelect = await findInLookup(page, TARGET_SELECT);
      const subCategorySelect = await findInLookup(page, SUB_CATEGORY_SELECT);
      expect(await targetSelect.getProperty('value')).toBe('d42_inventory');
      expect(await subCategorySelect.getProperty('value')).toBe(10);
    });

    it('is cleared when the inventory grouping target changes', async () => {
      const page = await setupInventoryLookup();
      await selectValue(page, TARGET_SELECT, inventoryTarget.value);
      await selectValue(page, SUB_CATEGORY_SELECT, 10);
      await selectValue(page, TARGET_SELECT, 2);

      expect(await findInLookup(page, SUB_CATEGORY_SELECT)).toBeFalsy();

      const lookup = await page.find('fw-fb-field-lookup');
      expect(await lookup.getProperty('dataResponse')).toEqual(
        expect.objectContaining({ target: 2, subCategory: '' })
      );
    });
  });
});
