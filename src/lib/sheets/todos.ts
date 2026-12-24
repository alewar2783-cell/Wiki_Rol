import { z } from "zod";

// Los pendientes de un personaje: tareas sueltas, juntas por el nombre de su grupo («Magia», «Deudas»…).

export const MAX_TODO_TEXT = 300;
export const MAX_TODO_GROUP = 60;

export const todoSchema = z.object({
  id: z.uuid(),
  group: z.string(),
  text: z.string(),
  done: z.boolean(),
});
export type SheetTodo = z.infer<typeof todoSchema>;
export const todosSchema = z.array(todoSchema);

export type TodoGroup = { name: string; items: SheetTodo[]; done: number };

/** Un grupo por nombre, en el orden en que aparecieron. Dentro, lo hecho baja al final. */
export function groupTodos(todos: readonly SheetTodo[]): TodoGroup[] {
  const groups = new Map<string, SheetTodo[]>();
  for (const todo of todos) groups.set(todo.group, [...(groups.get(todo.group) ?? []), todo]);
  return [...groups].map(([name, items]) => ({
    name,
    items: [...items.filter((one) => !one.done), ...items.filter((one) => one.done)],
    done: items.filter((one) => one.done).length,
  }));
}
