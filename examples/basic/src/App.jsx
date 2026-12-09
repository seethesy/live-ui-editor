import { Block, EditablePage, Plural, T, useText } from "live-ui-editor";

const products = [
  { name: "Sourdough loaf", price: "$8" },
  { name: "Cinnamon roll", price: "$4" },
  { name: "Seeded rye", price: "$9" },
];

export function App() {
  const searchPlaceholder = useText("shop.search.placeholder", "Search the menu…");
  return (
    <main className="shop">
      <EditablePage pageKey="home">
        <Block id="hero" name="Welcome banner">
          <section className="hero">
            <h1>
              <T id="home.hero.title" values={{ shop: "Corner Bakery" }}>
                {"Welcome to {shop}"}
              </T>
            </h1>
            <p>
              <T id="home.hero.subtitle">Fresh bread every morning, baked in small batches.</T>
            </p>
            <a className="button" href="#menu">
              <T id="home.hero.cta">See today's menu</T>
            </a>
          </section>
        </Block>

        <Block id="menu" name="Today's menu" width={8}>
          <section className="card" id="menu">
            <h2>
              <T id="home.menu.title">Today's menu</T>
            </h2>
            <input className="search" placeholder={searchPlaceholder} data-live-text="shop.search.placeholder" />
            <ul>
              {products.map((product) => (
                <li key={product.name}>
                  <span>{product.name}</span>
                  <strong>{product.price}</strong>
                </li>
              ))}
            </ul>
            <p className="muted">
              <Plural id="home.menu.count" count={products.length} one="{count} item today" other="{count} items today" />
            </p>
          </section>
        </Block>

        <Block id="hours" name="Opening hours" width={4}>
          <section className="card">
            <h2>
              <T id="home.hours.title">Opening hours</T>
            </h2>
            <p>
              <T id="home.hours.weekdays">Monday to Friday, 7am to 6pm</T>
            </p>
            <p>
              <T id="home.hours.weekend">Saturday and Sunday, 8am to 2pm</T>
            </p>
          </section>
        </Block>

        <Block id="news" name="News">
          <section className="card">
            <h2>
              <T id="home.news.title">This week</T>
            </h2>
            <p>
              <T id="home.news.body">Our pumpkin loaf is back for the autumn.</T>
            </p>
          </section>
        </Block>
      </EditablePage>
    </main>
  );
}
