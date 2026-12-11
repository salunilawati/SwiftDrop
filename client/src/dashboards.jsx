
// ==========================================
// IMPORTS
// ==========================================

import { useState } from 'react';

import {
  api,
  run,
  useData,
  useAreas,
  Form,
  OrderCard
} from './common.jsx';


// ==========================================
// CUSTOMER DASHBOARD
// ==========================================

export function Customer() {

  const [orders, load] = useData('/orders');
  const areas = useAreas();


  // Parcel Booking Form Fields
  const fields = [
    ['senderName', 'Sender name'],
    ['senderPhone', 'Sender phone', 'tel'],

    ['pickupArea', 'Pickup area', areas],
    ['pickupAddress', 'Pickup address'],

    ['receiverName', 'Receiver name'],
    ['receiverPhone', 'Receiver phone', 'tel'],

    ['dropArea', 'Drop-off area', areas],
    ['dropAddress', 'Drop-off address'],

    ['parcelType', 'Parcel type', [
      'Document',
      'Box',
      'Food',
      'Other'
    ]],

    ['weight', 'Weight (kg)', 'number'],
    ['description', 'Description']
  ];


  // Book a Delivery
  const book = async (data, form) => {

    const { data: q } = await api.post('/quote', data);

    if (!confirm(
      `${q.distance} km, fare Rs ${q.fare}. Book this delivery?`
    )) {
      return;
    }

    await api.post('/orders', data);

    form.reset();

    await load();

    alert('Delivery booked');
  };


  return (
    <>

      <h2>Send a parcel</h2>

      <Form
        fields={fields}
        button="Check fare"
        onSubmit={book}
      />


      <h2>Your deliveries</h2>

      {orders?.length === 0 && (
        <p>
          No deliveries yet. Book your first parcel above.
        </p>
      )}


      {/* Display Customer Orders */}
      {orders?.map(o => (

        <OrderCard key={o._id} o={o}>

          {o.rider && (
            <p>
              Rider: {o.rider.name}, {o.rider.phone}
            </p>
          )}

          {o.status !== 'Delivered' && (
            <p className="otp">
              Delivery OTP: <b>{o.otp}</b>.
              Share it only when the parcel arrives.
            </p>
          )}

        </OrderCard>

      ))}

    </>
  );
}


// ==========================================
// RIDER DASHBOARD
// ==========================================

export function Rider() {

  const [data, load] = useData('/rider');
  const areas = useAreas();


  // Show Loading Message
  if (!data) {
    return <p>Loading</p>;
  }

  const { profile, orders } = data;


  // Check Rider Application Status
  if (profile.status !== 'active') {
    return (
      <h2>
        Your application is {profile.status}
      </h2>
    );
  }


  // Update Rider Availability or Area
  const update = body => run(async () => {
    await api.patch('/rider', body);
    await load();
  });


  // Perform Rider Order Actions
  const act = (id, action, body) => run(async () => {
    await api.post(
      `/rider/orders/${id}/${action}`,
      body
    );

    await load();
  });


  // Reusable Action Button
  const button = (o, action, label) => (
    <button onClick={() => act(o._id, action)}>
      {label}
    </button>
  );


  return (
    <>

      {/* Rider Availability */}
      <h2>
        {profile.available
          ? 'You are available'
          : 'You are unavailable'}
      </h2>

      <button
        onClick={() => update({
          available: !profile.available
        })}
      >
        {profile.available
          ? 'Go unavailable'
          : 'Go available'}
      </button>


      {/* Update Current Area */}
      <label>
        Current area

        <select
          value={profile.area}
          onChange={e => update({
            area: e.target.value
          })}
        >
          {areas.map(a => (
            <option key={a}>
              {a}
            </option>
          ))}
        </select>
      </label>


      {/* Rider Assignments */}
      <h2>Assignments and history</h2>

      {!orders.length && (
        <p>
          No assignments yet. Stay available to receive one.
        </p>
      )}


      {orders.map(o => (

        <OrderCard key={o._id} o={o}>

          {/* Accept or Reject Assignment */}
          {o.status === 'Assigned' && (
            <>
              {button(o, 'accept', 'Accept')}
              {button(o, 'reject', 'Reject')}
            </>
          )}


          {/* Mark Parcel as Picked Up */}
          {o.status === 'Accepted' && (
            button(o, 'pickup', 'Mark picked up')
          )}


          {/* Start Delivery Transit */}
          {o.status === 'Picked Up' && (
            button(o, 'transit', 'Start transit')
          )}


          {/* Confirm Delivery Using Customer OTP */}
          {o.status === 'In Transit' && (

            <Form
              fields={[
                ['otp', 'Customer OTP']
              ]}
              button="Confirm delivery"

              onSubmit={async d => {
                await api.post(
                  `/rider/orders/${o._id}/deliver`,
                  d
                );

                await load();
              }}
            />

          )}

        </OrderCard>

      ))}

    </>
  );
}


// ==========================================
// ADMIN DASHBOARD
// ==========================================

export function Admin() {

  const [sort, setSort] = useState('date');

  const [data, load] = useData(
    `/admin?sort=${sort}`
  );


  // Show Loading Message
  if (!data) {
    return <p>Loading</p>;
  }

  const { users, orders, revenue } = data;


  // Calculate Dashboard Statistics
  const riders = users.filter(
    u => u.role === 'rider'
  );

  const delivered = orders.filter(
    o => o.status === 'Delivered'
  ).length;


  // Update User or Rider Status
  const setStatus = (id, status) => run(async () => {
    await api.patch(
      `/admin/users/${id}`,
      { status }
    );

    await load();
  });


  // Assign Rider to an Order
  const assign = (id, riderId) => run(async () => {
    await api.post(
      `/admin/orders/${id}/assign`,
      { riderId }
    );

    await load();
  });


  return (
    <>

      {/* ================================== */}
      {/* DASHBOARD OVERVIEW */}
      {/* ================================== */}

      <h2>Overview</h2>

      <p>
        {users.length - riders.length} customers,
        {' '}{riders.length} riders and applicants,
        {' '}{orders.length} orders
        ({orders.length - delivered} open,
        {' '}{delivered} delivered).

        Delivered fares: Rs {revenue}.
      </p>


      {/* ================================== */}
      {/* PEOPLE MANAGEMENT */}
      {/* ================================== */}

      <h2>People</h2>

      <div className="scroll">

        <table>
          <tbody>

            {users.map(u => (

              <tr key={u._id}>

                <td>
                  {u.name}
                  <br />
                  {u.email}
                </td>

                <td>
                  {u.role}

                  {u.license && (
                    ` (${u.vehicle}, ${u.license})`
                  )}
                </td>

                <td>
                  {u.status}
                </td>

                <td>

                  {/* Approve or Reactivate User */}
                  {u.status !== 'active' && (
                    <button
                      onClick={() => setStatus(u._id, 'active')}
                    >
                      {u.status === 'suspended'
                        ? 'Reactivate'
                        : 'Approve'}
                    </button>
                  )}


                  {/* Reject Rider Application */}
                  {u.status === 'pending' && (
                    <button
                      onClick={() => setStatus(u._id, 'rejected')}
                    >
                      Reject
                    </button>
                  )}


                  {/* Suspend Active User */}
                  {u.status === 'active' && (
                    <button
                      onClick={() => setStatus(u._id, 'suspended')}
                    >
                      Suspend
                    </button>
                  )}

                </td>

              </tr>

            ))}

          </tbody>
        </table>

      </div>


      {/* ================================== */}
      {/* ORDER MANAGEMENT */}
      {/* ================================== */}

      <h2>Orders</h2>


      {/* Sort Orders */}
      <label>
        Sort by

        <select
          value={sort}
          onChange={e => setSort(e.target.value)}
        >
          <option value="date">Newest</option>
          <option value="distance">Distance</option>
          <option value="fare">Fare</option>
        </select>

      </label>


      {/* Display All Orders */}
      {orders.map(o => (

        <OrderCard key={o._id} o={o}>

          <p>
            Customer: {o.customer?.name}.
            Rider: {o.rider?.name ?? 'none'}
          </p>


          {/* Assign Rider */}
          {['Pending', 'Assigned'].includes(o.status) && (

            <>

              {/* Automatic Rider Assignment */}
              <button
                onClick={() => assign(o._id)}
              >
                Auto-assign
              </button>


              {/* Manual Rider Assignment */}
              <select
                value=""
                aria-label="Assign manually"

                onChange={e => assign(
                  o._id,
                  e.target.value
                )}
              >
                <option value="" disabled>
                  Assign manually
                </option>

                {riders
                  .filter(r => r.available && r.status === 'active')
                  .map(r => (

                    <option
                      key={r._id}
                      value={r._id}
                    >
                      {r.name} ({r.area})
                    </option>

                  ))}

              </select>

            </>

          )}

        </OrderCard>

      ))}

    </>
  );
}
