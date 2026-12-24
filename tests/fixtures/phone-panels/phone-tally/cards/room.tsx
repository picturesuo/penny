/** The fixture's card of `fill` height, as Penny's idea tree is: its last line stands at the foot of the room it gets. */
export default function Room() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        height: "100%",
      }}
    >
      <p style={{ margin: 0 }}>Top of the room</p>
      <p style={{ margin: 0 }}>Foot of the room</p>
    </div>
  );
}
