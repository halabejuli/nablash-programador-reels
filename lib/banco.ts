// Banco inicial de captions para el sacacorchos eléctrico, con el estilo de los captions de Nablash:
// gancho con una situación + beneficio + CTA de comentar + promos. {PALABRA} se reemplaza por la del producto.
// Se edita desde Ajustes → Banco de captions.

const A = (gancho: string, beneficio: string) =>
  `${gancho}\n${beneficio}\n🍷 Comentá {PALABRA} y te llega el link por privado, o entrá desde el link del perfil\n🚚 Envío gratis a todo el país · Hasta 15% OFF en tu primera compra`;

const B = (texto: string) =>
  `${texto}\n\nHasta 15% OFF en tu primera compra\nEnvío gratis a todo el país\nComentá {PALABRA} y te mando el link, o conseguilo desde el link de nuestro perfil`;

export const BANCO_SACACORCHOS: string[] = [
  A("Llegaron todos, la picada está servida y alguien pregunta: ¿quién abre el vino? 🍷", "Con el sacacorchos eléctrico lo abre cualquiera en segundos, sin fuerza."),
  B("Si sos el que siempre termina con el corcho partido adentro de la botella, esto es para vos. Apoyás, apretás y listo."),
  A("Ese momento en que el corcho se rompe y todos te miran 😅", "Con el sacacorchos eléctrico el corcho sale entero, siempre."),
  B("Un botón. Eso es todo lo que hace falta para abrir un vino."),
  A("Cena de viernes, música, todo perfecto… menos el sacacorchos de siempre 🍷", "Apretás un botón y el vino está abierto antes de que termine el tema."),
  B("El regalo que nadie espera y todos terminan usando. Para el que tiene todo, menos ganas de pelearse con un corcho."),
  A("Tu viejo con el sacacorchos de palanca: cinco minutos. Vos con este: unos segundos ⏱️", "Sin fuerza, sin vueltas y sin corcho roto."),
  B("Abrir un vino no debería ser un deporte. Apoyás el sacacorchos, apretás y sale solo."),
  A("Domingo de asado y el vino esperando 🔥", "Que el asador se ocupe de la parrilla. El vino se abre solo con un botón."),
  B("Hay mil formas de abrir un vino. Esta es la única en la que no tenés que hacer fuerza."),
  A("¿Sos de los que le piden a otro que abra el vino? 🙋", "Con el sacacorchos eléctrico ya no hace falta: lo abrís vos en segundos."),
  B("Para las cenas en casa, los asados con amigos y ese vino que guardabas para una ocasión especial."),
  A("La cara de tu abuela cuando ve que el vino se abre solo 😂", "Apoyás, apretás y el corcho sale entero. Así de simple."),
  B("El sacacorchos que no te hace quedar mal adelante de nadie."),
  A("After office en casa y el vino abierto antes de sacar las copas 🍷", "Un botón y listo. Sin fuerza y sin corcho roto."),
  B("Si tenés un vino esperando en la alacena, ya sabés qué te falta."),
  A("Tu cuñado haciendo fuerza con el sacacorchos de siempre… 😅", "Mientras tanto, vos apretás un botón y servís."),
  B("Menos forcejeo, más brindis. El sacacorchos eléctrico abre la botella en segundos."),
  A("Picada, amigos y un tinto que no se abre 🧀🍷", "Con el sacacorchos eléctrico se termina el problema: un botón y a servir."),
  B("Lo dejás arriba de la mesada y se convierte en lo más usado de la cocina."),
  A("¿Quién más rompió un corcho intentando abrir un vino? 🙋‍♂️", "Con este no pasa más: el corcho sale entero."),
  B("Regalale a tu viejo algo que va a usar todos los fines de semana."),
  A("Ese vino especial merece abrirse bien 🍷", "Sin pedacitos de corcho flotando. Apoyás, apretás y listo."),
  B("No hace falta fuerza, ni técnica, ni práctica. Solo apretar un botón."),
  A("Primera cita en casa y el corcho no sale. Plan arruinado 😬", "Con el sacacorchos eléctrico abrís el vino en segundos y quedás como un crack."),
  B("El sacacorchos de siempre tiene los días contados."),
  A("Mesa larga, mucha gente y varias botellas para abrir 🍷🍷🍷", "Con el sacacorchos eléctrico las abrís todas sin cansarte."),
  B("Para los que disfrutan el vino, pero no la lucha con el corcho."),
  A("Fin de semana largo, vinos para abrir 🍷", "Que no te agarre el corcho roto: con un botón sale entero."),
  B("Cumpleaños, cenas, asados: en todos aparece el mismo problema. Y tiene solución."),
  A("Tu abuelo lo abría con lo que tenía a mano. Vos, con un botón 😎", "El sacacorchos eléctrico lo hace solo, sin esfuerzo."),
  B("Abrís el vino con una mano y con la otra seguís con la picada."),
  A("Cuando el sacacorchos de palanca te deja la mano roja 😣", "Pasate al eléctrico: apoyás, apretás y el corcho sale solo."),
  B("Quedate con el momento, no con el corcho. El sacacorchos eléctrico lo hace por vos."),
  A("El brindis no puede esperar 🥂", "Un botón y el vino está abierto en segundos."),
  B("Lo prueba uno en la mesa y todos preguntan dónde lo compraste."),
  A("¿Te pasó de empujar el corcho para adentro de la botella? 😩", "Con el sacacorchos eléctrico el corcho sale entero y el vino queda limpio."),
  B("Ni palanca, ni tirabuzón, ni fuerza. Un botón."),
  A("Noche de pizza y vino en casa 🍕🍷", "Sin pelear con el corcho: un botón y a servir."),
  B("Si cada vez que hay vino te toca abrirlo a vos, este es tu nuevo mejor aliado."),
  A("Navidad, la familia entera y una botella detrás de otra 🎄🍷", "Con el sacacorchos eléctrico las abrís todas sin hacer fuerza."),
  B("Para el amigo invisible: un regalo útil que se usa en todas las fiestas."),
  A("Año Nuevo, el brindis listo… y el vino cerrado 🥂", "Un botón y a brindar, sin corcho roto."),
  B("El detalle que cambia cualquier comida en casa: abrir el vino sin esfuerzo y sin romper el corcho."),
  A("Mirá cómo sale el corcho: entero y sin esfuerzo 👀", "Así funciona el sacacorchos eléctrico. Apoyás y apretás."),
  B("Abrir un vino en segundos, sin hacer fuerza, es posible."),
  A("Ese amigo que siempre trae vino pero nunca sacacorchos 🙄", "Tené el eléctrico en casa y se terminó el problema."),
  B("Simple: lo apoyás arriba de la botella, apretás el botón y el corcho sale solo."),
  A("Sábado a la noche, velas, música y el corcho que no sale 🕯️🍷", "Con un botón el vino se abre solo y la noche sigue."),
  B("La mejor forma de abrir un vino es la que no te hace pensar en el corcho."),
];
