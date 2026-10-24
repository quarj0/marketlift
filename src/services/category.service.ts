import { graphqlRequest } from "@/lib/api-client";
import { mapCategory, type ApiCategory } from "@/lib/api-mappers";
import { CATEGORY_FIELDS } from "@/lib/graphql-fragments";
import type { CategoryConfiguration } from "@/types";

// During a rolling backend release, older schemas lack posting metadata.
// Keep discovery working until the API has been upgraded.
async function categoryRequest<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  try {
    return await graphqlRequest<T>(query, variables);
  } catch (error) {
    if (!(error instanceof Error) || !/Cannot query field ["'](?:minimumImages|searchKeywords)["']/.test(error.message)) throw error;
    return graphqlRequest<T>(query.replace(/\b(?:minimumImages|searchKeywords)\b/g, ''), variables);
  }
}

export const categoryService = {
  async getCategories() {
    const data = await categoryRequest<{ categories: ApiCategory[] }>(
      `query Categories { categories { ${CATEGORY_FIELDS} } }`,
    );
    return data.categories.map(mapCategory);
  },

  async getConfiguration(
    categoryId: string,
  ): Promise<CategoryConfiguration | null> {
    const data = await categoryRequest<{ category: ApiCategory | null }>(
      `query Category($id: String!) { category(id: $id) { ${CATEGORY_FIELDS} } }`,
      { id: categoryId },
    );
    return data.category ? mapCategory(data.category) : null;
  },

  async getFieldOptions(
    categoryId: string,
    fieldId: string,
    parentValue?: string,
    search?: string,
  ) {
    const data = await graphqlRequest<{
      categoryFieldOptions: Array<{ value: string; label: string }>;
    }>(
      `query CategoryFieldOptions($categoryId:String!,$fieldId:String!,$parentValue:String,$search:String){
        categoryFieldOptions(categoryId:$categoryId,fieldId:$fieldId,parentValue:$parentValue,search:$search,limit:250){value label}
      }`,
      {
        categoryId,
        fieldId,
        parentValue: parentValue || null,
        search: search || null,
      },
    );
    return data.categoryFieldOptions ?? [];
  },

  async getConfigurations(): Promise<CategoryConfiguration[]> {
    return this.getCategories();
  },
};
