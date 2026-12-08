import { createRecipe } from '../recipe/recipe';
import { Recipe } from '../recipe/recipe';

class NestedRecipeMother {
  constructor(private _recipe: Readonly<Recipe>) {}

  build() {
    return this._recipe;
  }

  withSomeIngredients(): NestedRecipeMother {
    return this._extendWith({
      ingredients: [
        {
          name: 'Salt',
        },
        {
          name: 'Pepper',
        },
      ],
    });
  }

  private _extendWith(recipe: Partial<Recipe>) {
    return new NestedRecipeMother({
      ...this._recipe,
      ...recipe,
    });
  }
}

class RecipeMother {
  withBasicInfo(name: string): NestedRecipeMother {
    const slug = name
      .toLowerCase()
      .replace(/ +/g, '-')
      .replace(/([^\w-])/g, '');
    return new NestedRecipeMother(
      createRecipe({
        description: `A delicious ${name}.`,
        id: `rec_${slug}`,
        ingredients: [],
        name,
        pictureUri: `https://placeholder.marmicode.io/${slug}.jpg`,
        steps: [],
      }),
    );
  }
}

export const recipeMother = new RecipeMother();
